import { Injectable, inject } from '@angular/core';
import type { PuzzleBookmarkType } from '@chesspecker/api-definitions';

import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { TrainingCycleRow } from '@app/repository/definition/training-schema.interface';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { puzzleStructure } from '@app/util/puzzle-structure';
import { PreviousAttempt, difficultyScore, median } from '@app/util/training/cycle-difficulty';
import { CycleCandidate, buildCycleOrder } from '@app/util/training/cycle-order';

interface PersonalHistory {
	readonly bookmarks: ReadonlyMap<string, PuzzleBookmarkType>;
	readonly attempts: ReadonlyMap<string, PreviousAttempt>;
	readonly medianMs: number | undefined;
}

@Injectable({
	providedIn: 'root',
})
export class OrderCycleUseCase {
	private readonly repository = inject(TrainingRepository);
	private readonly attempts = inject(PuzzleAttemptRepository);

	async execute(
		set: readonly PuzzleRow[],
		previous: TrainingCycleRow | undefined,
	): Promise<string[]> {
		const history = await this.history(previous);

		return buildCycleOrder(set.map((puzzle) => this.toCandidate(puzzle, history)));
	}

	private toCandidate(puzzle: PuzzleRow, history: PersonalHistory): CycleCandidate<string> {
		return {
			item: puzzle.lichessId,
			themes: puzzle.themes,
			score: difficultyScore({
				rating: puzzle.rating,
				structure: puzzleStructure(puzzle),
				bookmark: history.bookmarks.get(puzzle.lichessId),
				attempt: history.attempts.get(puzzle.lichessId),
				medianMs: history.medianMs,
			}),
		};
	}

	private async history(previous: TrainingCycleRow | undefined): Promise<PersonalHistory> {
		const attempts = await this.previousAttempts(previous);

		return {
			bookmarks: await this.bookmarks(),
			attempts,
			medianMs: median([...attempts.values()].map((attempt) => attempt.durationMs)),
		};
	}

	private async bookmarks(): Promise<ReadonlyMap<string, PuzzleBookmarkType>> {
		const rows = await this.repository.list('puzzleBookmark');

		return new Map(
			rows.filter((row) => undefined === row.removedAt).map((row) => [row.lichessId, row.type]),
		);
	}

	private async previousAttempts(
		previous: TrainingCycleRow | undefined,
	): Promise<ReadonlyMap<string, PreviousAttempt>> {
		if (undefined === previous) {
			return new Map();
		}

		const attempts = await this.attempts.listCycleAttempts(previous.uuid);

		return new Map(attempts.map((attempt) => [attempt.lichessId, attempt]));
	}
}
