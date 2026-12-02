import { Injectable, inject } from '@angular/core';

import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { PushBookmarksUseCase } from '@app/use-case/sync/push-bookmarks.use-case';
import { toHistoryEvent } from '@app/util/bookmark-merge';

/**
 * Always a tombstone, synced or not: the removal is an event the account has to record, and
 * another device may have filed the exercise already, so the next pull would bring it back if
 * the row simply left.
 */
@Injectable({
	providedIn: 'root',
})
export class DeletePuzzleBookmarkUseCase {
	private readonly repository = inject(PuzzleBookmarkRepository);
	private readonly pushBookmarksUseCase = inject(PushBookmarksUseCase);

	async execute(current: BookmarkRow, attemptUuid?: string): Promise<void> {
		const now = new Date();
		const tombstone: BookmarkRow = {
			...current,
			updatedAt: now,
			removedAt: now,
			history: [...(current.history ?? []), toHistoryEvent(null, now, attemptUuid)],
		};

		await this.repository.upsert('puzzleBookmark', tombstone);
		await this.pushBookmarksUseCase.execute([tombstone]);
	}
}
