import { Injectable, inject } from '@angular/core';
import type { PuzzleBookmark, PuzzleBookmarkType } from '@chesspecker/api-definitions';

import { AttemptRepository } from '@app/repository/attempt.repository';
import { BookmarkLocalRepository } from '@app/repository/bookmark-local.repository';
import {
	BookmarkHistoryRow,
	BookmarkRow,
} from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { SessionStore } from '@app/store/session.store';
import {
	adoptRemote,
	isPending,
	isSameVersion,
	markSent,
	markSynced,
	mergeBookmarks,
} from '@app/util/bookmark-merge';

/**
 * The two sides of a bookmark: this device, which always answers, and the account, which
 * answers when there is a session and a trip. Everything is written here first, so filing
 * an exercise offline is not a lesser thing than filing it online.
 */
@Injectable({
	providedIn: 'root',
})
export class BookmarkMirrorUseCase {
	private readonly localRepository = inject(BookmarkLocalRepository);
	private readonly attemptRepository = inject(AttemptRepository);
	private readonly remoteRepository = inject(PuzzleBookmarkRepository);
	private readonly sessionStore = inject(SessionStore);

	async read(): Promise<readonly BookmarkRow[]> {
		const rows = await this.localRepository.list('bookmark');

		return this.backfill(rows);
	}

	async push(): Promise<void> {
		const rows = await this.localRepository.list('bookmark');

		for (const row of rows) {
			if (isPending(row)) {
				await this.pushRow(row);
			}
		}
	}

	/** Writes the row here and hands back what the device holds afterwards, pushed or not. */
	async file(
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
			history: [...(current?.history ?? []), this.event(type, now, attemptUuid)],
		};

		await this.localRepository.upsert('bookmark', row);

		return (await this.pushRow(row)) ?? row;
	}

	/**
	 * Always a tombstone, synced or not: the removal is an event the account has to record,
	 * and another device may have filed the exercise already, so the next pull would bring
	 * it back if the row simply left.
	 */
	async unfile(current: BookmarkRow, attemptUuid?: string): Promise<void> {
		const now = new Date();
		const tombstone: BookmarkRow = {
			...current,
			updatedAt: now,
			removedAt: now,
			history: [...(current.history ?? []), this.event(null, now, attemptUuid)],
		};

		await this.localRepository.upsert('bookmark', tombstone);
		await this.pushRow(tombstone);
	}

	/**
	 * Brings the account's lists down, settles them against this device and writes the
	 * outcome. What comes back is read from the store afterwards rather than assembled from
	 * the three moves, so a row nothing had to be done to is not lost on the way out.
	 */
	async pull(): Promise<readonly BookmarkRow[]> {
		const local = await this.localRepository.list('bookmark');
		const { save, drop, push } = mergeBookmarks(local, await this.remoteRepository.list());
		const before = new Map(local.map((row) => [row.lichessId, row]));
		const dropped = drop.flatMap((lichessId) => {
			const row = before.get(lichessId);

			return undefined === row ? [] : [{ ...row, removedAt: row.updatedAt }];
		});

		await this.upsertUnchanged([...save, ...dropped], before);
		await Promise.all(push.map((row) => this.pushRow(row)));

		return this.localRepository.list('bookmark');
	}

	private async upsertUnchanged(
		rows: readonly BookmarkRow[],
		before: ReadonlyMap<string, BookmarkRow>,
	): Promise<void> {
		await this.localRepository.transaction(['bookmark'], 'readwrite', async (transaction) => {
			const bookmarks = transaction.table('bookmark');

			for (const next of rows) {
				const stored = await bookmarks.find(next.lichessId);
				const isUnchanged = isSameVersion(stored, before.get(next.lichessId));

				if (isUnchanged) {
					await bookmarks.upsert(next);
				}
			}
		});
	}

	/**
	 * One row up. A trip that does not happen is not a failure: the row keeps its unsynced
	 * mark and the next pull takes it, which is what an offline device needs.
	 */
	private async pushRow(row: BookmarkRow): Promise<BookmarkRow | null> {
		if (!this.sessionStore.isAuthenticated()) {
			return undefined === row.removedAt ? row : null;
		}

		try {
			return await this.send(row);
		} catch {
			return row;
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
			await this.localRepository.update('bookmark', row.lichessId, (current) =>
				markSynced(current, event),
			);
		}

		const sealed = await this.localRepository.update('bookmark', row.lichessId, (current) =>
			adoptRemote(markSent(current, row.updatedAt), stored),
		);

		return sealed ?? row;
	}

	private async sendCurrent(row: BookmarkRow): Promise<PuzzleBookmark | null> {
		if (undefined !== row.removedAt) {
			await this.remoteRepository.remove(row.lichessId, undefined, row.attemptUuid, row.updatedAt);

			return null;
		}

		return this.remoteRepository.upsert(
			row.lichessId,
			row.type,
			row.updatedAt,
			undefined,
			row.attemptUuid,
		);
	}

	private async sendEvent(
		lichessId: string,
		event: BookmarkHistoryRow,
	): Promise<PuzzleBookmark | null> {
		if (null === event.type) {
			await this.remoteRepository.remove(lichessId, event.uuid, event.attemptUuid, event.createdAt);

			return null;
		}

		return this.remoteRepository.upsert(
			lichessId,
			event.type,
			event.createdAt,
			event.uuid,
			event.attemptUuid,
		);
	}

	private async backfill(rows: readonly BookmarkRow[]): Promise<readonly BookmarkRow[]> {
		const updated: BookmarkRow[] = [];

		for (const row of rows) {
			if (undefined !== row.history) {
				updated.push(row);

				continue;
			}

			const attempt = await this.attemptRepository.findNearestBefore(row.lichessId, row.updatedAt);
			const event = this.event(row.type, row.updatedAt, attempt?.uuid);
			const backfilled = { ...row, history: [event] };

			await this.localRepository.upsert('bookmark', backfilled);
			updated.push(backfilled);
		}

		return updated;
	}

	private event(
		type: BookmarkRow['type'] | null,
		createdAt: Date,
		attemptUuid?: string,
	): BookmarkHistoryRow {
		return {
			uuid: crypto.randomUUID(),
			type,
			createdAt,
			...(undefined === attemptUuid ? {} : { attemptUuid }),
		};
	}
}
