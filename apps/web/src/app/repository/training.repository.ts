import { Injectable } from '@angular/core';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';
import { shuffle } from '@app/util/shuffle';
import { pendingTrainings } from '@app/util/sync/tree-owners';

@Injectable({
	providedIn: 'root',
})
export class TrainingRepository extends GenericRepository<AppSchema> {
	async countByRating(ratingMin: number, ratingMax: number): Promise<number> {
		return this.countBy('puzzle', 'rating', IDBKeyRange.bound(ratingMin, ratingMax));
	}

	async listRandomByRating(
		ratingMin: number,
		ratingMax: number,
		limit: number,
	): Promise<PuzzleRow[]> {
		if (0 >= limit) {
			return [];
		}

		const rows = await this.listBy('puzzle', 'rating', IDBKeyRange.bound(ratingMin, ratingMax));

		return shuffle(rows.filter((row) => undefined !== row.uuid)).slice(0, limit);
	}

	async listPuzzles(lichessIds: readonly string[]): Promise<PuzzleRow[]> {
		const rows = await this.transaction(['puzzle'], 'readonly', (transaction) => {
			const puzzles = transaction.table('puzzle');

			return Promise.all(lichessIds.map((lichessId) => puzzles.find(lichessId)));
		});

		return rows.filter((row): row is PuzzleRow => undefined !== row);
	}

	/** The trainings with something to push, read straight off the pending index. */
	async listPendingUuids(): Promise<readonly string[]> {
		return this.transaction([...SYNC_ENTITIES], 'readonly', (transaction) =>
			pendingTrainings(transaction),
		);
	}
}
