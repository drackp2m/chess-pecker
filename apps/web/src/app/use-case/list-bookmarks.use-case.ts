import { Injectable, inject } from '@angular/core';

import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { toHistoryEvent } from '@app/util/bookmark-merge';

@Injectable({
	providedIn: 'root',
})
export class ListBookmarksUseCase {
	private readonly repository = inject(PuzzleBookmarkRepository);
	private readonly attemptRepository = inject(PuzzleAttemptRepository);

	async execute(): Promise<readonly BookmarkRow[]> {
		const rows = await this.repository.list('puzzleBookmark');
		const updated: BookmarkRow[] = [];

		for (const row of rows) {
			if (undefined !== row.history) {
				updated.push(row);

				continue;
			}

			const attempt = await this.attemptRepository.findNearestBefore(row.lichessId, row.updatedAt);
			const event = toHistoryEvent(row.type, row.updatedAt, attempt?.uuid);
			const backfilled = { ...row, history: [event] };

			await this.repository.upsert('puzzleBookmark', backfilled);
			updated.push(backfilled);
		}

		return updated;
	}
}
