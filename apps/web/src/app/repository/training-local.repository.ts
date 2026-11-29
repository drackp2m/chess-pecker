import { Injectable } from '@angular/core';

import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';
import { shuffle } from '@app/util/shuffle';

@Injectable({
	providedIn: 'root',
})
export class TrainingLocalRepository extends GenericRepository<AppSchema> {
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
}
