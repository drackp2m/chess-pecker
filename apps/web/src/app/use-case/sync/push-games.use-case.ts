import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { GameSyncClash, PushGamesResult } from '@chesspecker/api-definitions';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { GameRepository } from '@app/repository/game.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { AdoptServerGameUseCase } from '@app/use-case/sync/adopt-server-game.use-case';
import { HttpError } from '@app/util/http-error';
import { GameBatch, nextGameBatch } from '@app/util/sync/game-batch';
import { refuseGame, sealGame } from '@app/util/sync/game-settlement';
import { NOTHING_SETTLED, SyncConfirmCount, addSettled } from '@app/util/sync/push-settlement';
import { readGameSyncClash } from '@app/util/sync/sync-clash';

export interface GamePushReport extends SyncConfirmCount {
	readonly interrupted: boolean;
}

type GamePushAnswer =
	| { readonly kind: 'answered'; readonly result: PushGamesResult }
	| { readonly kind: 'refused'; readonly reason: string }
	| { readonly kind: 'clash'; readonly clash: GameSyncClash | undefined }
	| { readonly kind: 'outdated' }
	| { readonly kind: 'unreachable' };

interface GamePushPass {
	readonly settled: SyncConfirmCount;
	readonly interrupted: boolean;
	readonly isOver: boolean;
}

export const NOTHING_PUSHED: GamePushReport = { ...NOTHING_SETTLED, interrupted: false };

const REFUSING_STATUS = new Set([400, 403, 413, 422]);

const STOPPED: GamePushPass = { settled: NOTHING_SETTLED, interrupted: false, isOver: true };

@Injectable({
	providedIn: 'root',
})
export class PushGamesUseCase {
	private readonly repository = inject(GameRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly adoptServerGameUseCase = inject(AdoptServerGameUseCase);

	async execute(): Promise<GamePushReport> {
		let settled = NOTHING_SETTLED;

		for (let request = 0; request < SyncPolicy.maxRequestsPerRun; request += 1) {
			const batch = nextGameBatch(await this.repository.listPending());

			if (0 === batch.rows.length) {
				break;
			}

			const pass = await this.pushBatch(batch);

			settled = addSettled(settled, pass.settled);

			if (pass.interrupted || pass.isOver) {
				return { ...settled, interrupted: pass.interrupted };
			}
		}

		return { ...settled, interrupted: false };
	}

	private async pushBatch(batch: GameBatch): Promise<GamePushPass> {
		const answer = await this.send(batch);

		switch (answer.kind) {
			case 'answered':
				return progressed(await this.settle(batch, answer.result));
			case 'refused':
				return progressed(await this.refuse(batch, answer.reason));
			case 'clash':
				return this.adopt(answer.clash);
			case 'unreachable':
				return { ...STOPPED, interrupted: true };
			case 'outdated':
				return STOPPED;
		}
	}

	private async adopt(clash: GameSyncClash | undefined): Promise<GamePushPass> {
		if (undefined === clash) {
			return STOPPED;
		}

		const outcome = await this.adoptServerGameUseCase.execute(clash);

		return 'unreachable' === outcome
			? { ...STOPPED, interrupted: true }
			: { settled: NOTHING_SETTLED, interrupted: false, isOver: false };
	}

	private async settle(batch: GameBatch, result: PushGamesResult): Promise<SyncConfirmCount> {
		const syncedAt = new Date(result.receivedAt);
		const rejectedAt = new Date();
		const reasons = new Map(
			result.rejected.map((rejection) => [rejection.clientRef, rejection.reason]),
		);

		return this.repository.transaction(['game'], 'readwrite', async (transaction) => {
			const table = transaction.table('game');
			let settled = NOTHING_SETTLED;

			for (const sent of batch.rows) {
				const clientRef = sent.clientRef ?? sent.uuid;
				const reason = reasons.get(clientRef);
				const uuid = result.uuids[clientRef];

				if (undefined !== reason) {
					settled = addSettled(settled, await refuseGame(table, sent, rejectedAt, reason));
				} else if (undefined !== uuid) {
					settled = addSettled(settled, await sealGame(table, sent, uuid, syncedAt));
				}
			}

			return settled;
		});
	}

	private async refuse(batch: GameBatch, reason: string): Promise<SyncConfirmCount> {
		const rejectedAt = new Date();

		return this.repository.transaction(['game'], 'readwrite', async (transaction) => {
			const table = transaction.table('game');
			let settled = NOTHING_SETTLED;

			for (const sent of batch.rows) {
				settled = addSettled(settled, await refuseGame(table, sent, rejectedAt, reason));
			}

			return settled;
		});
	}

	private async send(batch: GameBatch): Promise<GamePushAnswer> {
		for (let attempt = 0; attempt <= SyncPolicy.retryBackoffMs.length; attempt += 1) {
			try {
				const result = await this.apiSdk.POST.sync('/game', { params: batch.request });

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

function progressed(settled: SyncConfirmCount): GamePushPass {
	return { settled, interrupted: false, isOver: 0 === settled.confirmed + settled.rejected };
}

function toFinalAnswer(error: unknown): GamePushAnswer | undefined {
	if (HttpError.hasStatus(error, HttpStatusCode.UpgradeRequired)) {
		return { kind: 'outdated' };
	}

	if (HttpError.hasStatus(error, HttpStatusCode.Conflict)) {
		return { kind: 'clash', clash: readGameSyncClash(error) };
	}

	if (!(error instanceof HttpErrorResponse) || !REFUSING_STATUS.has(error.status)) {
		return undefined;
	}

	const reason = HttpError.toFailure(error) ?? `HTTP ${error.status.toString()}`;

	return { kind: 'refused', reason };
}

function wait(delay: number): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(() => {
			resolve();
		}, delay);
	});
}
