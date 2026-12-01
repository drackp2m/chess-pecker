import { Injectable, inject } from '@angular/core';
import type {
	SyncClash,
	TrainingAttempt,
	TrainingAttemptHistory,
} from '@chesspecker/api-definitions';

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { TrainingRepository } from '@app/repository/training.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { CachePuzzlesUseCase } from '@app/use-case/cache-puzzles.use-case';

/** Pages per visit: an empty device finishes filling up on the next one. */
const MAX_PAGES = 20;

export type TrainingRestore =
	{ readonly state: 'whole' | 'partial' } | { readonly state: 'clash'; readonly clash: SyncClash };

const WHOLE: TrainingRestore = { state: 'whole' };

const PARTIAL: TrainingRestore = { state: 'partial' };

/**
 * Pulls back the history this device lacks, filling gaps only. An attempt is recognised by
 * the plan slot it fills: matching on uuid would duplicate.
 */
@Injectable({
	providedIn: 'root',
})
export class TrainingRestoreUseCase {
	private readonly apiSdk = inject(ApiSdkService);
	private readonly repository = inject(TrainingRepository);
	private readonly cachePuzzlesUseCase = inject(CachePuzzlesUseCase);

	/**
	 * Silent on purpose: a failed restore must not bring the sync cycle down. Returns whether
	 * the history came out whole, which is what lets the global `attempt` cut move forward, or
	 * the clash that stopped it.
	 */
	async execute(trainingUuid: string): Promise<TrainingRestore> {
		return this.download(trainingUuid).catch(() => PARTIAL);
	}

	private async download(trainingUuid: string): Promise<TrainingRestore> {
		let since = (await this.repository.find('attemptCursor', trainingUuid))?.cursor;

		for (let page = 0; page < MAX_PAGES; page += 1) {
			const history = await this.fetch(trainingUuid, since);
			const clash = await this.absorb(trainingUuid, history.attempts);

			if (undefined !== clash) {
				return { state: 'clash', clash };
			}

			since = history.cursor;

			await this.repository.upsert('attemptCursor', {
				trainingUuid,
				cursor: history.cursor,
				updatedAt: new Date(),
			});

			if (!history.hasMore) {
				return WHOLE;
			}
		}

		return PARTIAL;
	}

	private async fetch(
		trainingUuid: string,
		since: string | undefined,
	): Promise<TrainingAttemptHistory> {
		const history = await this.apiSdk.GET.training('/:uuid/attempt', {
			path: { uuid: trainingUuid },
			query: undefined === since ? {} : { since },
			cancellable: false,
		});

		await this.cachePuzzlesUseCase.execute(history.attempts.map((attempt) => attempt.puzzle));

		return history;
	}

	private async absorb(
		trainingUuid: string,
		attempts: readonly TrainingAttempt[],
	): Promise<SyncClash | undefined> {
		for (const attempt of attempts) {
			const row = this.toRow(trainingUuid, attempt);
			const stored = await this.findBySlot(row);

			if (undefined !== stored && isRival(stored, attempt)) {
				return { entity: 'attempt', clientRef: stored.uuid };
			}

			await this.fill(stored, row, attempt);
		}

		return undefined;
	}

	private async fill(
		stored: AttemptRow | undefined,
		row: AttemptRow,
		attempt: TrainingAttempt,
	): Promise<void> {
		if (undefined === stored) {
			await this.repository.upsert('attempt', row);

			return;
		}

		if (stored.uuid === attempt.clientRef) {
			await this.repository.delete('attempt', stored.uuid);
			await this.repository.upsert('attempt', row);

			return;
		}

		// Nothing here is overwritten, but a gap is filled: a row written before the server
		// sent the position never knew it.
		if (undefined === stored.position && undefined !== row.position) {
			await this.repository.upsert('attempt', { ...stored, position: row.position });
		}
	}

	private async findBySlot(row: AttemptRow): Promise<AttemptRow | undefined> {
		if (undefined !== row.cycleItemUuid) {
			return this.repository.findBy('attempt', 'cycleItemUuid', row.cycleItemUuid);
		}

		if (undefined === row.roundUuid) {
			return undefined;
		}

		return this.repository.findBy('attempt', 'roundUuid-puzzleUuid', [
			row.roundUuid,
			row.puzzleUuid,
		]);
	}

	private toRow(trainingUuid: string, attempt: TrainingAttempt): AttemptRow {
		const identity = {
			trainingUuid,
			kind: attempt.kind,
			puzzleUuid: attempt.puzzle.uuid,
			lichessId: attempt.puzzle.lichessId,
			...(undefined === attempt.roundUuid ? {} : { roundUuid: attempt.roundUuid }),
			...(undefined === attempt.cycleItemUuid ? {} : { cycleItemUuid: attempt.cycleItemUuid }),
		};

		return {
			...identity,
			uuid: attempt.uuid,
			durationMs: attempt.durationMs,
			record: attempt.record,
			freePlayRuns: attempt.freePlayRuns,
			solved: attempt.solved,
			closure: attempt.closure,
			hintUsed: attempt.hintUsed,
			mistakeCount: attempt.mistakeCount,
			createdAt: new Date(attempt.createdAt),
			updatedAt: new Date(attempt.updatedAt),
			...(undefined === attempt.position ? {} : { position: attempt.position }),
			// It came from the server, so it is never the only copy: it does not count as pending.
			syncedAt: new Date(),
		};
	}
}

function isRival(stored: AttemptRow, attempt: TrainingAttempt): boolean {
	return (
		undefined !== stored.pendingSince &&
		stored.uuid !== attempt.uuid &&
		stored.uuid !== attempt.clientRef
	);
}
