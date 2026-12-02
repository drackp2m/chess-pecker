import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { PuzzleBookmark, PuzzleBookmarkType } from '@chesspecker/api-definitions';
import {
	IDBCursor,
	IDBDatabase,
	IDBFactory,
	IDBIndex,
	IDBKeyRange,
	IDBObjectStore,
	IDBRequest,
	IDBTransaction,
} from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';
import { DeletePuzzleBookmarkUseCase } from '@app/use-case/delete-puzzle-bookmark.use-case';
import { PullBookmarksUseCase } from '@app/use-case/sync/pull-bookmarks.use-case';
import { PushBookmarksUseCase } from '@app/use-case/sync/push-bookmarks.use-case';
import { UpsertPuzzleBookmarkUseCase } from '@app/use-case/upsert-puzzle-bookmark.use-case';
import { isPending } from '@app/util/bookmark-merge';

const LICHESS_ID = 'abcde';

const OLD = new Date('2026-08-01T10:00:00.000Z');

const NEW = new Date('2026-08-02T10:00:00.000Z');

const NOW = new Date('2026-08-03T10:00:00.000Z');

interface BookmarkWrite {
	readonly params: { readonly type: PuzzleBookmarkType; readonly updatedAt: string };
}

interface Gate<T> {
	readonly promise: Promise<T>;
	readonly open: (value: T) => void;
}

function gate<T>(): Gate<T> {
	let open: (value: T) => void = (_value) => undefined;
	const promise = new Promise<T>((resolve) => {
		open = resolve;
	});

	return {
		promise,
		open: (value) => {
			open(value);
		},
	};
}

function remoteBookmark(type: PuzzleBookmarkType, updatedAt: Date): PuzzleBookmark {
	return {
		uuid: 'bookmark-1',
		lichessId: LICHESS_ID,
		type,
		createdAt: OLD.toISOString(),
		updatedAt: updatedAt.toISOString(),
	};
}

function pending(): BookmarkRow {
	return {
		lichessId: LICHESS_ID,
		type: 'favorite',
		createdAt: OLD,
		updatedAt: OLD,
		history: [{ uuid: 'event-1', type: 'favorite', createdAt: OLD }],
	};
}

function settled(): BookmarkRow {
	return {
		lichessId: LICHESS_ID,
		type: 'favorite',
		createdAt: OLD,
		updatedAt: OLD,
		syncedAt: OLD,
		history: [{ uuid: 'event-1', type: 'favorite', createdAt: OLD, syncedAt: OLD }],
	};
}

async function hasPending(): Promise<boolean> {
	return (await TestBed.inject(PuzzleBookmarkRepository).list('puzzleBookmark')).some(isPending);
}

function configure() {
	Object.assign(globalThis, {
		indexedDB: new IDBFactory(),
		IDBCursor,
		IDBDatabase,
		IDBIndex,
		IDBKeyRange,
		IDBObjectStore,
		IDBRequest,
		IDBTransaction,
	});

	const remote = {
		list: vi.fn((): Promise<readonly PuzzleBookmark[]> => Promise.resolve([])),
		upsert: vi.fn((_route: string, request: BookmarkWrite): Promise<PuzzleBookmark> =>
			Promise.resolve(remoteBookmark(request.params.type, new Date(request.params.updatedAt))),
		),
		remove: vi.fn((): Promise<void> => Promise.resolve()),
	};
	const apiSdk = {
		GET: { puzzleBookmark: remote.list },
		PUT: { puzzleBookmark: remote.upsert },
		DELETE: { puzzleBookmark: remote.remove },
	};

	TestBed.resetTestingModule();
	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: apiSdk },
			{ provide: SessionStore, useValue: { isAuthenticated: signal(true) } },
		],
	});

	return {
		remote,
		local: TestBed.inject(PuzzleBookmarkRepository),
		upsertBookmark: TestBed.inject(UpsertPuzzleBookmarkUseCase),
		deleteBookmark: TestBed.inject(DeletePuzzleBookmarkUseCase),
		pushBookmarks: TestBed.inject(PushBookmarksUseCase),
		pullBookmarks: TestBed.inject(PullBookmarksUseCase),
	};
}

async function current(local: PuzzleBookmarkRepository): Promise<BookmarkRow> {
	const row = await local.find('puzzleBookmark', LICHESS_ID);

	if (undefined === row) {
		throw new Error('The exercise is not filed on this device');
	}

	return row;
}

describe('the bookmark use cases, while a trip to the account is in flight', () => {
	let remote: ReturnType<typeof configure>['remote'];
	let local: PuzzleBookmarkRepository;
	let upsertBookmark: UpsertPuzzleBookmarkUseCase;
	let deleteBookmark: DeletePuzzleBookmarkUseCase;
	let pushBookmarks: PushBookmarksUseCase;
	let pullBookmarks: PullBookmarksUseCase;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(NOW);

		({ remote, local, upsertBookmark, deleteBookmark, pushBookmarks, pullBookmarks } = configure());
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	describe('push', () => {
		let trip: Gate<PuzzleBookmark>;
		let pushing: Promise<unknown>;

		beforeEach(async () => {
			trip = gate<PuzzleBookmark>();
			remote.upsert.mockImplementationOnce(() => trip.promise);

			await local.upsert('puzzleBookmark', pending());

			pushing = pushBookmarks.execute();

			await vi.waitFor(() => {
				expect(remote.upsert).toHaveBeenCalledTimes(1);
			});
			vi.setSystemTime(NOW);
		});

		it('keeps a filing made while the push was in flight', async () => {
			await upsertBookmark.execute(LICHESS_ID, await current(local), 'hard');

			trip.open(remoteBookmark('favorite', OLD));
			await pushing;

			const row = await current(local);

			expect(row.type).toBe('hard');
			expect(row.history?.map((entry) => entry.type)).toEqual(['favorite', 'hard']);
		});

		it('keeps an unfiling made while the push was in flight', async () => {
			await deleteBookmark.execute(await current(local));

			trip.open(remoteBookmark('favorite', OLD));
			await pushing;

			await expect(current(local)).resolves.toMatchObject({ removedAt: NOW });
		});

		it('leaves waiting the event that did not go up yet', async () => {
			remote.upsert.mockRejectedValue(new Error('offline'));

			await upsertBookmark.execute(LICHESS_ID, await current(local), 'hard');

			trip.open(remoteBookmark('favorite', OLD));
			await pushing;

			const filing = (await current(local)).history?.find((entry) => 'hard' === entry.type);

			expect(filing).toBeDefined();
			expect(filing?.syncedAt).toBeUndefined();
			await expect(hasPending()).resolves.toBe(true);
		});
	});

	describe('pull', () => {
		it('does not overwrite a row that changed while the lists came down', async () => {
			const lists = gate<readonly PuzzleBookmark[]>();

			remote.list.mockImplementationOnce(() => lists.promise);
			remote.upsert.mockRejectedValue(new Error('offline'));

			await local.upsert('puzzleBookmark', settled());

			const pulling = pullBookmarks.execute();

			await vi.waitFor(() => {
				expect(remote.list).toHaveBeenCalledTimes(1);
			});
			vi.setSystemTime(NOW);

			await upsertBookmark.execute(LICHESS_ID, await current(local), 'hard');

			lists.open([remoteBookmark('easy', NEW)]);
			await pulling;

			await expect(current(local)).resolves.toMatchObject({ type: 'hard', updatedAt: NOW });
		});
	});
});
