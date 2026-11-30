import { Injectable } from '@angular/core';

import {
	PuzzleSetRow,
	PuzzleSetSchema,
} from '@app/repository/definition/puzzle-set-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';

@Injectable({
	providedIn: 'root',
})
export class PuzzleSetRepository extends GenericRepository<PuzzleSetSchema> {
	async findLatest(): Promise<PuzzleSetRow | undefined> {
		const sets = await this.list('puzzleSet');

		return sets.reduce<PuzzleSetRow | undefined>(
			(latest, set) =>
				undefined === latest || latest.createdAt.getTime() < set.createdAt.getTime() ? set : latest,
			undefined,
		);
	}
}
