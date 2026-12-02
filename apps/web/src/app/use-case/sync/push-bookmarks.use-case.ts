import { Injectable, inject } from '@angular/core';
import type { PuzzleBookmark } from '@chesspecker/api-definitions';

import { SyncPush } from '@app/definition/sync-transfer.type';
import {
	BookmarkHistoryRow,
	BookmarkRow,
} from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';
import { adoptRemote, isPending, markSent, markSynced } from '@app/util/bookmark-merge';

/**
 * A trip that does not happen is not a failure: the row keeps its unsynced mark and the next
 * pull takes it, which is what an offline device needs.
 */
@Injectable({
	providedIn: 'root',
})
export class PushBookmarksUseCase {
	private readonly repository = inject(PuzzleBookmarkRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly sessionStore = inject(SessionStore);

	async execute(rows?: readonly BookmarkRow[]): Promise<SyncPush<BookmarkRow>> {
		if (!this.sessionStore.isAuthenticated()) {
			return { settled: [], isChanged: false };
		}

		const pending = rows ?? (await this.repository.list('puzzleBookmark')).filter(isPending);
		const pushed = await Promise.all(
			pending.map(async (row) => ({ row, sealed: await this.pushRow(row) })),
		);
		const settled = pushed.flatMap(({ sealed }) => (undefined === sealed ? [] : [sealed]));
		const isChanged = pushed.some(
			({ row, sealed }) =>
				undefined !== sealed && sealed.updatedAt.getTime() > row.updatedAt.getTime(),
		);

		return { settled, isChanged };
	}

	private async pushRow(row: BookmarkRow): Promise<BookmarkRow | undefined> {
		try {
			return await this.send(row);
		} catch {
			return undefined;
		}
	}

	private async send(row: BookmarkRow): Promise<BookmarkRow> {
		const history = row.history ?? [];
		let stored = 0 === history.length ? await this.sendCurrent(row) : null;

		for (const event of history) {
			if (undefined !== event.syncedAt) {
				continue;
			}

			stored = await this.sendEvent(row.lichessId, event);
			await this.repository.update('puzzleBookmark', row.lichessId, (current) =>
				markSynced(current, event),
			);
		}

		const sealed = await this.repository.update('puzzleBookmark', row.lichessId, (current) =>
			adoptRemote(markSent(current, row.updatedAt), stored),
		);

		return sealed ?? row;
	}

	/**
	 * `updatedAt` travels so the row does not arrive claiming to be newer than it is: one
	 * filed offline reaches the server whenever the trip is possible, not when it happened.
	 */
	private async sendCurrent(row: BookmarkRow): Promise<PuzzleBookmark | null> {
		const path = { lichessId: row.lichessId };
		const version = { ...withAttempt(row.attemptUuid), updatedAt: row.updatedAt.toISOString() };

		if (undefined !== row.removedAt) {
			await this.apiSdk.DELETE.puzzleBookmark('/:lichessId', { path, query: version });

			return null;
		}

		return this.apiSdk.PUT.puzzleBookmark('/:lichessId', {
			path,
			params: { type: row.type, ...version },
		});
	}

	private async sendEvent(
		lichessId: string,
		event: BookmarkHistoryRow,
	): Promise<PuzzleBookmark | null> {
		const path = { lichessId };
		const version = {
			eventUuid: event.uuid,
			...withAttempt(event.attemptUuid),
			updatedAt: event.createdAt.toISOString(),
		};

		if (null === event.type) {
			await this.apiSdk.DELETE.puzzleBookmark('/:lichessId', { path, query: version });

			return null;
		}

		return this.apiSdk.PUT.puzzleBookmark('/:lichessId', {
			path,
			params: { type: event.type, ...version },
		});
	}
}

function withAttempt(attemptUuid: string | undefined): { attemptUuid?: string } {
	return undefined === attemptUuid ? {} : { attemptUuid };
}
