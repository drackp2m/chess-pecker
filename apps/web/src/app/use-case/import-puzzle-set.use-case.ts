import { Injectable, inject } from '@angular/core';

import { StoredPuzzleSet } from '@app/definition/puzzle-set.type';
import { Puzzle } from '@app/definition/puzzle.type';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { PuzzleSetRow } from '@app/repository/definition/puzzle-set-schema.interface';
import { PuzzleSetRepository } from '@app/repository/puzzle-set.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';

@Injectable({
	providedIn: 'root',
})
export class ImportPuzzleSetUseCase {
	private readonly puzzles = inject(PuzzleRepository);
	private readonly sets = inject(PuzzleSetRepository);

	async execute(name: string, puzzles: readonly Puzzle[]): Promise<StoredPuzzleSet> {
		const now = new Date();

		await this.writePuzzles(puzzles, now);

		const set: PuzzleSetRow = {
			uuid: crypto.randomUUID(),
			name,
			lichessIds: puzzles.map((puzzle) => puzzle.id),
			createdAt: now,
			updatedAt: now,
		};

		await this.sets.upsert('puzzleSet', set);

		return { uuid: set.uuid, name: set.name, puzzles };
	}

	/**
	 * One transaction for the batch, reading each row first so re-importing a set does
	 * not drop the server `uuid` an earlier download left on it.
	 */
	private async writePuzzles(puzzles: readonly Puzzle[], now: Date): Promise<void> {
		await this.puzzles.transaction(['puzzle'], 'readwrite', async (transaction) => {
			const table = transaction.table('puzzle');

			await Promise.all(
				puzzles.map(async (puzzle) => {
					const stored = await table.find(puzzle.id);

					await table.upsert(this.toRow(puzzle, stored, now));
				}),
			);
		});
	}

	private toRow(puzzle: Puzzle, stored: PuzzleRow | undefined, now: Date): PuzzleRow {
		return {
			lichessId: puzzle.id,
			fen: puzzle.fen,
			moves: puzzle.moves,
			rating: puzzle.rating,
			themes: puzzle.themes,
			createdAt: stored?.createdAt ?? now,
			updatedAt: now,
			...(undefined === stored?.uuid ? {} : { uuid: stored.uuid }),
			...(undefined === stored?.syncedAt ? {} : { syncedAt: stored.syncedAt }),
		};
	}
}
