import { Injectable, inject } from '@angular/core';

import { SyncPull } from '@app/definition/sync-transfer.type';
import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PushBookmarksUseCase } from '@app/use-case/sync/push-bookmarks.use-case';
import { isSameVersion, mergeBookmarks } from '@app/util/bookmark-merge';

/**
 * Brings the account's lists down, settles them against this device and writes the outcome.
 * What comes back is read from the store afterwards rather than assembled from the three
 * moves, so a row nothing had to be done to is not lost on the way out.
 */
@Injectable({
	providedIn: 'root',
})
export class PullBookmarksUseCase {
	private readonly repository = inject(PuzzleBookmarkRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly pushBookmarksUseCase = inject(PushBookmarksUseCase);

	async execute(): Promise<SyncPull<BookmarkRow>> {
		const local = await this.repository.list('puzzleBookmark');
		// Uncancellable: the lists are pulled as a session opens, and logging in navigates right
		// after, which would cut the trip off before it started.
		const remote = await this.apiSdk.GET.puzzleBookmark('', { cancellable: false });
		const { save, drop, push } = mergeBookmarks(local, remote);
		const before = new Map(local.map((row) => [row.lichessId, row]));
		const dropped = drop.flatMap((lichessId) => {
			const row = before.get(lichessId);

			return undefined === row ? [] : [{ ...row, removedAt: row.updatedAt }];
		});

		const isWritten = await this.upsertUnchanged([...save, ...dropped], before);
		const pushed = await this.pushBookmarksUseCase.execute(push);

		return {
			rows: await this.repository.list('puzzleBookmark'),
			isChanged: isWritten || pushed.isChanged,
		};
	}

	private async upsertUnchanged(
		rows: readonly BookmarkRow[],
		before: ReadonlyMap<string, BookmarkRow>,
	): Promise<boolean> {
		return this.repository.transaction(['puzzleBookmark'], 'readwrite', async (transaction) => {
			const bookmarks = transaction.table('puzzleBookmark');
			let isWritten = false;

			for (const next of rows) {
				const stored = await bookmarks.find(next.lichessId);
				const isUnchanged = isSameVersion(stored, before.get(next.lichessId));

				if (isUnchanged) {
					await bookmarks.upsert(next);
					isWritten = true;
				}
			}

			return isWritten;
		});
	}
}
