import { Injectable, inject } from '@angular/core';
import type { PuzzleBookmarkType } from '@chesspecker/api-definitions';

import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { PushBookmarksUseCase } from '@app/use-case/sync/push-bookmarks.use-case';
import { toHistoryEvent } from '@app/util/bookmark-merge';

/** Writes the row here and hands back what the device holds afterwards, pushed or not. */
@Injectable({
	providedIn: 'root',
})
export class UpsertPuzzleBookmarkUseCase {
	private readonly repository = inject(PuzzleBookmarkRepository);
	private readonly pushBookmarksUseCase = inject(PushBookmarksUseCase);

	async execute(
		lichessId: string,
		current: BookmarkRow | undefined,
		type: PuzzleBookmarkType,
		attemptUuid?: string,
	): Promise<BookmarkRow> {
		const now = new Date();
		// Built from scratch rather than spread over the old row: re-filing an exercise that
		// was unfiled has to leave the tombstone behind, not carry it along.
		const row: BookmarkRow = {
			lichessId,
			type,
			...(undefined === attemptUuid ? {} : { attemptUuid }),
			createdAt: current?.createdAt ?? now,
			updatedAt: now,
			history: [...(current?.history ?? []), toHistoryEvent(type, now, attemptUuid)],
		};

		await this.repository.upsert('puzzleBookmark', row);

		const { settled } = await this.pushBookmarksUseCase.execute([row]);

		return settled[0] ?? row;
	}
}
