import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { PushTrainingResult, SyncClash } from '@chesspecker/api-definitions';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { TrainingRepository } from '@app/repository/training.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { AdoptServerTreeUseCase } from '@app/use-case/sync/adopt-server-tree.use-case';
import {
	BuildTrainingPushUseCase,
	TrainingTreePush,
} from '@app/use-case/sync/build-training-push.use-case';
import { ConfirmPushUseCase } from '@app/use-case/sync/confirm-push.use-case';
import { OrphanRepairUseCase } from '@app/use-case/sync/orphan-repair.use-case';
import { RejectPushUseCase } from '@app/use-case/sync/reject-push.use-case';
import { RekeyUseCase } from '@app/use-case/sync/rekey.use-case';
import { HttpError } from '@app/util/http-error';
import { NOTHING_SETTLED, SyncConfirmCount, addSettled } from '@app/util/sync/push-settlement';
import { readSyncClash } from '@app/util/sync/sync-clash';

export interface SyncPushReport {
	readonly confirmed: number;
	readonly rejected: number;
	/** Trainings still holding something to push when the pass ends. */
	readonly pendingTrainings: number;
	/** Cut short by something transient: the network, a 5xx, a request that never returned. */
	readonly interrupted: boolean;
}

type PushAnswer =
	| { readonly kind: 'answered'; readonly result: PushTrainingResult }
	| { readonly kind: 'refused'; readonly reason: string }
	| { readonly kind: 'clash'; readonly clash: SyncClash | undefined }
	| { readonly kind: 'outdated' }
	| { readonly kind: 'unreachable' };

interface PushOutcome {
	readonly settled: SyncConfirmCount;
	readonly interrupted: boolean;
	readonly outdated: boolean;
}

interface PushPass extends PushOutcome {
	/** The training's final uuid, when this request is the one that just gave it one. */
	readonly trainingUuid: string | undefined;
}

/**
 * A 4xx over the whole tree is not a data clash but a request the server will never accept,
 * and retrying it would spin in place forever. A 413 is one of them: with the byte budget the
 * tree already fits, so being over the ceiling means one row is too big on its own.
 */
const REFUSING_STATUS = new Set([400, 403, 413, 422]);

/**
 * Everything written here and not up there, pushed on its own. The unit is a training's tree,
 * and a cut push repeats safely: the server looks up the retry key before inserting.
 */
@Injectable({
	providedIn: 'root',
})
export class PushTrainingsUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly buildTrainingPushUseCase = inject(BuildTrainingPushUseCase);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly rekey = inject(RekeyUseCase);
	private readonly confirmPushUseCase = inject(ConfirmPushUseCase);
	private readonly rejectPushUseCase = inject(RejectPushUseCase);
	private readonly orphans = inject(OrphanRepairUseCase);
	private readonly adoptServerTreeUseCase = inject(AdoptServerTreeUseCase);

	async execute(): Promise<SyncPushReport> {
		let settled = NOTHING_SETTLED;
		let interrupted = false;

		await this.reattachOrphans();

		for (const trainingUuid of await this.repository.listPendingUuids()) {
			const outcome = await this.pushTraining(trainingUuid);

			settled = addSettled(settled, outcome.settled);

			// The network will not be back for the next tree: the rest waits for the next pass.
			if (outcome.interrupted) {
				interrupted = true;

				break;
			}

			if (outcome.outdated) {
				break;
			}
		}

		const pending = await this.repository.listPendingUuids();

		return { ...settled, pendingTrainings: pending.length, interrupted };
	}

	private async reattachOrphans(): Promise<void> {
		try {
			await this.orphans.execute();
		} catch (error) {
			console.error('Could not reattach the rows that still name a parent by its old uuid', error);
		}
	}

	/** One tree in as many requests as it takes: what does not fit goes in the next. */
	private async pushTraining(uuid: string): Promise<PushOutcome> {
		let trainingUuid = uuid;
		let settled = NOTHING_SETTLED;

		for (let request = 0; request < SyncPolicy.maxRequestsPerRun; request += 1) {
			const push = await this.buildTrainingPushUseCase.execute(trainingUuid);

			if (undefined === push) {
				break;
			}

			const pass = await this.pushOnce(push);

			settled = addSettled(settled, pass.settled);
			trainingUuid = pass.trainingUuid ?? trainingUuid;

			// With not one row sealed or refused, sending the same again would change nothing.
			if (pass.interrupted || 0 === pass.settled.confirmed + pass.settled.rejected) {
				return { settled, interrupted: pass.interrupted, outdated: pass.outdated };
			}
		}

		return { settled, interrupted: false, outdated: false };
	}

	private async pushOnce(push: TrainingTreePush): Promise<PushPass> {
		const answer = await this.send(push);

		if ('clash' === answer.kind) {
			return this.adopt(push, answer.clash);
		}

		if ('unreachable' === answer.kind || 'outdated' === answer.kind) {
			return {
				settled: NOTHING_SETTLED,
				interrupted: 'unreachable' === answer.kind,
				outdated: 'outdated' === answer.kind,
				trainingUuid: undefined,
			};
		}

		if ('refused' === answer.kind) {
			const settled = await this.rejectPushUseCase.execute(push, answer.reason);

			return { settled, interrupted: false, outdated: false, trainingUuid: undefined };
		}

		// Keys before seals: sealing a row that has not moved yet would leave the server on one
		// uuid and this side on another.
		await this.rekey.execute(push.trainingUuid, answer.result.uuids);

		return {
			settled: await this.confirmPushUseCase.execute(push, answer.result),
			interrupted: false,
			outdated: false,
			trainingUuid: answer.result.uuids.training[push.trainingUuid],
		};
	}

	private async adopt(push: TrainingTreePush, clash: SyncClash | undefined): Promise<PushPass> {
		const outcome = await this.adoptServerTreeUseCase.execute(push.trainingUuid, clash);

		return {
			settled: NOTHING_SETTLED,
			interrupted: 'unreachable' === outcome,
			outdated: false,
			trainingUuid: undefined,
		};
	}

	private async send(push: TrainingTreePush): Promise<PushAnswer> {
		for (let attempt = 0; attempt <= SyncPolicy.retryBackoffMs.length; attempt += 1) {
			try {
				const result = await this.apiSdk.POST.sync('/training', { params: push.request });

				return { kind: 'answered', result };
			} catch (error) {
				const answer = toFinalAnswer(error);

				if (undefined !== answer) {
					return answer;
				}

				const backoff = SyncPolicy.retryBackoffMs[attempt];

				if (undefined !== backoff) {
					await wait(backoff);
				}
			}
		}

		return { kind: 'unreachable' };
	}
}

function toFinalAnswer(error: unknown): PushAnswer | undefined {
	if (HttpError.hasStatus(error, HttpStatusCode.UpgradeRequired)) {
		return { kind: 'outdated' };
	}

	if (HttpError.hasStatus(error, HttpStatusCode.Conflict)) {
		return { kind: 'clash', clash: readSyncClash(error) };
	}

	const reason = toRefusal(error);

	return undefined === reason ? undefined : { kind: 'refused', reason };
}

function toRefusal(error: unknown): string | undefined {
	if (!(error instanceof HttpErrorResponse) || !REFUSING_STATUS.has(error.status)) {
		return undefined;
	}

	return HttpError.toFailure(error) ?? `HTTP ${error.status.toString()}`;
}

function wait(delay: number): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(() => {
			resolve();
		}, delay);
	});
}
