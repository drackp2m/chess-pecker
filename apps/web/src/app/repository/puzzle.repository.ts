import { Injectable } from '@angular/core';

import { PuzzleRow, PuzzleSchema } from '@app/repository/definition/puzzle-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';

@Injectable({
	providedIn: 'root',
})
export class PuzzleRepository extends GenericRepository<PuzzleSchema> {
	async countCatalog(): Promise<number> {
		return this.countBy('puzzle', 'uuid');
	}

	/**
	 * Reads the rows by id rather than the whole store: the same table holds the
	 * catalogue replica, which is tens of thousands of exercises.
	 */
	async listPuzzles(lichessIds: readonly string[]): Promise<PuzzleRow[]> {
		const rows = await this.transaction(['puzzle'], 'readonly', (transaction) => {
			const puzzles = transaction.table('puzzle');

			return Promise.all(lichessIds.map((lichessId) => puzzles.find(lichessId)));
		});

		return rows.filter((row): row is PuzzleRow => undefined !== row);
	}
}
