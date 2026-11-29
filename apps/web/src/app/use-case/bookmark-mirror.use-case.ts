import { Injectable, inject } from '@angular/core';
import type { PuzzleBookmark, PuzzleBookmarkType } from '@chesspecker/api-definitions';

import {
	BookmarkHistoryRow,
	BookmarkRow,
} from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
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
	private readonly repository = inject(PuzzleBookmarkRepository);
	private readonly attemptRepository = inject(PuzzleAttemptRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly sessionStore = inject(SessionStore);

	async read(): Promise<readonly BookmarkRow[]> {
		const rows = await this.repository.list('bookmark');

		return this.backfill(rows);
	}

	async push(): Promise<void> {
		const rows = await this.repository.list('bookmark');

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

		await this.repository.upsert('bookmark', row);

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

		await this.repository.upsert('bookmark', tombstone);
		await this.pushRow(tombstone);
	}

	/**
	 * Brings the account's lists down, settles them against this device and writes the
	 * outcome. What comes back is read from the store afterwards rather than assembled from
	 * the three moves, so a row nothing had to be done to is not lost on the way out.
	 */
	async pull(): Promise<readonly BookmarkRow[]> {
		const local = await this.repository.list('bookmark');
		// Uncancellable: the lists are pulled as a session opens, and logging in navigates right
		// after, which would cut the trip off before it started.
		const remote = await this.apiSdk.GET.puzzleBookmark('', { cancellable: false });
		const { save, drop, push } = mergeBookmarks(local, remote);
		const before = new Map(local.map((row) => [row.lichessId, row]));
		const dropped = drop.flatMap((lichessId) => {
			const row = before.get(lichessId);

			return undefined === row ? [] : [{ ...row, removedAt: row.updatedAt }];
		});

		await this.upsertUnchanged([...save, ...dropped], before);
		await Promise.all(push.map((row) => this.pushRow(row)));

		return this.repository.list('bookmark');
	}

	private async upsertUnchanged(
		rows: readonly BookmarkRow[],
		before: ReadonlyMap<string, BookmarkRow>,
	): Promise<void> {
		await this.repository.transaction(['bookmark'], 'readwrite', async (transaction) => {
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
			await this.repository.update('bookmark', row.lichessId, (current) =>
				markSynced(current, event),
			);
		}

		const sealed = await this.repository.update('bookmark', row.lichessId, (current) =>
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

			await this.repository.upsert('bookmark', backfilled);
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

function withAttempt(attemptUuid: string | undefined): { attemptUuid?: string } {
	return undefined === attemptUuid ? {} : { attemptUuid };
}
