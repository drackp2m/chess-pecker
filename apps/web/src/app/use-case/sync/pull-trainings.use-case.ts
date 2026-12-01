import { Injectable, inject } from '@angular/core';
import type { SyncSummary } from '@chesspecker/api-definitions';

import { SYNC_ENTITIES, TREE_SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncClashStore } from '@app/store/sync-clash.store';
import { AdoptServerTreeUseCase } from '@app/use-case/sync/adopt-server-tree.use-case';
import { DeclarePartialCyclesUseCase } from '@app/use-case/sync/declare-partial-cycles.use-case';
import { SyncStatus } from '@app/use-case/sync/get-sync-summary.use-case';
import { PullTrainingTreeUseCase, TreePull } from '@app/use-case/sync/pull-training-tree.use-case';
import { TrainingRestoreUseCase } from '@app/use-case/training-restore.use-case';

export interface SyncPullReport {
	readonly trainings: number;
	readonly rows: number;
	readonly interrupted: boolean;
}

interface Wanted {
	readonly tree: boolean;
	readonly attempts: boolean;
	readonly since: string | undefined;
}

type PullState = 'done' | 'partial' | 'unreachable';

interface PullOutcome {
	readonly rows: number;
	readonly state: PullState;
}

const NOTHING_PULLED: SyncPullReport = { trainings: 0, rows: 0, interrupted: false };

const NO_TREE: TreePull = { rows: 0, discarded: [] };

@Injectable({
	providedIn: 'root',
})
export class PullTrainingsUseCase {
	private readonly apiSdk = inject(ApiSdkService);
	private readonly trees = inject(PullTrainingTreeUseCase);
	private readonly restore = inject(TrainingRestoreUseCase);
	private readonly cursors = inject(SyncCursorRepository);
	private readonly declarePartialCyclesUseCase = inject(DeclarePartialCyclesUseCase);
	private readonly clashes = inject(SyncClashStore);
	private readonly adoptServerTreeUseCase = inject(AdoptServerTreeUseCase);

	async execute(status: SyncStatus): Promise<SyncPullReport> {
		const wanted = toWanted(status);

		await this.declarePartialCycles(status);

		if (!wanted.tree && !wanted.attempts) {
			return NOTHING_PULLED;
		}

		const listed = await this.list();

		if (undefined === listed) {
			return { ...NOTHING_PULLED, interrupted: true };
		}

		const report = await this.pullEach(listed, wanted);

		if (!report.interrupted) {
			await this.advanceCursors(status.summary);
		}

		return report;
	}

	/**
	 * A cycle truncated up in the cloud is whole down here until the download brings the short
	 * one, so the summary says it outright and the device writes the size it should have.
	 */
	private async declarePartialCycles(status: SyncStatus): Promise<void> {
		try {
			await this.declarePartialCyclesUseCase.execute(status.summary.partialCycles);
		} catch (error) {
			console.error('Could not mark the cycles the server reported as partial', error);
		}
	}

	private async list(): Promise<readonly string[] | undefined> {
		try {
			const trainings = await this.apiSdk.GET.training('', { cancellable: false });

			return trainings.map((training) => training.uuid);
		} catch {
			return undefined;
		}
	}

	private async pullEach(uuids: readonly string[], wanted: Wanted): Promise<SyncPullReport> {
		let rows = 0;
		let trainings = 0;
		let interrupted = false;

		for (const uuid of uuids) {
			const outcome = await this.pullOne(uuid, wanted);

			rows += outcome.rows;
			trainings += 'unreachable' === outcome.state ? 0 : 1;
			interrupted = interrupted || 'done' !== outcome.state;

			if ('unreachable' === outcome.state) {
				break;
			}
		}

		return { trainings, rows, interrupted };
	}

	private async pullOne(uuid: string, wanted: Wanted): Promise<PullOutcome> {
		let pulled = NO_TREE;

		if (wanted.tree) {
			try {
				pulled = await this.trees.execute(uuid, wanted.since);
			} catch {
				return { rows: 0, state: 'unreachable' };
			}
		}

		for (const discard of pulled.discarded) {
			this.clashes.report(discard);
		}

		const isDiscarded = pulled.discarded.some((discard) => uuid === discard.trainingUuid);

		if (!wanted.attempts && !isDiscarded) {
			return { rows: pulled.rows, state: 'done' };
		}

		return { rows: pulled.rows, state: await this.restoreAttempts(uuid) };
	}

	private async restoreAttempts(uuid: string): Promise<PullState> {
		const restored = await this.restore.execute(uuid);

		if ('clash' !== restored.state) {
			return 'whole' === restored.state ? 'done' : 'partial';
		}

		const adopted = await this.adoptServerTreeUseCase.execute(uuid, restored.clash);

		return 'adopted' === adopted ? 'done' : adopted;
	}

	private async advanceCursors(summary: SyncSummary): Promise<void> {
		for (const entity of SYNC_ENTITIES) {
			const { cursor, count } = summary.entities[entity];

			await this.cursors.upsertCursor(entity, { cursor, count });
		}
	}
}

function toWanted(status: SyncStatus): Wanted {
	return {
		tree: TREE_SYNC_ENTITIES.some((entity) => status.behind.includes(entity)),
		attempts: status.behind.includes('attempt'),
		since: status.treeCursor,
	};
}
