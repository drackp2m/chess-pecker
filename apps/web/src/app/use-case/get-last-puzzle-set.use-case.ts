import { Injectable, inject } from '@angular/core';

import { StoredPuzzleSet } from '@app/definition/puzzle-set.type';
import { PuzzleSetRepository } from '@app/repository/puzzle-set.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { PuzzleMapper } from '@app/util/puzzle-mapper';

/** The set a reload reopens with: the last one imported. */
@Injectable({
	providedIn: 'root',
})
export class GetLastPuzzleSetUseCase {
	private readonly puzzles = inject(PuzzleRepository);
	private readonly sets = inject(PuzzleSetRepository);

	async execute(): Promise<StoredPuzzleSet | undefined> {
		const last = await this.sets.findLatest();

		if (undefined === last) {
			return undefined;
		}

		const rows = await this.puzzles.listPuzzles(last.lichessIds);

		return {
			uuid: last.uuid,
			name: last.name,
			puzzles: rows.map((row) => PuzzleMapper.toPuzzle(row)),
		};
	}
}
