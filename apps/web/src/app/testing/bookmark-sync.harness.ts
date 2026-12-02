import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { PuzzleBookmark, PuzzleBookmarkType } from '@chesspecker/api-definitions';
import { vi } from 'vitest';

import {
	BookmarkHistoryRow,
	BookmarkRow,
} from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { PuzzleBookmarkRepository } from '@app/repository/puzzle-bookmark.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';
import { isPending } from '@app/util/bookmark-merge';

export const LICHESS_ID = 'abcde';

export const OTHER_ID = 'fghij';

export const ATTEMPT = '0b7e3c1a-5f7e-4d0a-9c1e-2b8f6a4d3e21';

export const OLD = new Date('2026-08-01T10:00:00.000Z');

export const NEW = new Date('2026-08-02T10:00:00.000Z');

export const NOW = new Date('2026-08-03T10:00:00.000Z');

export interface BookmarkHarnessOptions {
	readonly rows?: readonly BookmarkRow[];
	readonly remote?: readonly PuzzleBookmark[];
	readonly authenticated?: boolean;
	readonly nearestAttempt?: string;
}

interface BookmarkWrite {
	readonly path: { readonly lichessId: string };
	readonly params: {
		readonly type: PuzzleBookmarkType;
		readonly updatedAt: string;
		readonly eventUuid?: string;
		readonly attemptUuid?: string;
	};
}

export function putRequest(
	lichessId: string,
	type: PuzzleBookmarkType,
	updatedAt: Date,
	eventUuid?: string,
	attemptUuid?: string,
): [string, unknown] {
	const params = { type, eventUuid, attemptUuid, updatedAt: updatedAt.toISOString() };

	return ['/:lichessId', { path: { lichessId }, params }];
}

export function deleteRequest(
	lichessId: string,
	eventUuid: string | undefined,
	attemptUuid: string | undefined,
	updatedAt: Date,
): [string, unknown] {
	const query = { eventUuid, attemptUuid, updatedAt: updatedAt.toISOString() };

	return ['/:lichessId', { path: { lichessId }, query }];
}

export function row(over: Partial<BookmarkRow> = {}): BookmarkRow {
	return {
		lichessId: LICHESS_ID,
		type: 'favorite',
		createdAt: OLD,
		updatedAt: OLD,
		...over,
	};
}

export function event(over: Partial<BookmarkHistoryRow> = {}): BookmarkHistoryRow {
	return {
		uuid: 'event-1',
		type: 'favorite',
		createdAt: OLD,
		...over,
	};
}

export function settled(over: Partial<BookmarkRow> = {}): BookmarkRow {
	return row({ syncedAt: OLD, history: [event({ syncedAt: OLD })], ...over });
}

export function remoteBookmark(over: Partial<PuzzleBookmark> = {}): PuzzleBookmark {
	return {
		uuid: 'bookmark-1',
		lichessId: LICHESS_ID,
		type: 'hard',
		createdAt: OLD.toISOString(),
		updatedAt: OLD.toISOString(),
		...over,
	};
}

export async function hasPending(): Promise<boolean> {
	return (await TestBed.inject(PuzzleBookmarkRepository).list('puzzleBookmark')).some(isPending);
}

function updateStored(
	stored: Map<string, BookmarkRow>,
	lichessId: string,
	change: (current: BookmarkRow) => BookmarkRow,
): Promise<BookmarkRow | undefined> {
	const current = stored.get(lichessId);
	const next = undefined === current ? undefined : change(current);

	if (undefined !== next) {
		stored.set(lichessId, next);
	}

	return Promise.resolve(next);
}

function localRepository(stored: Map<string, BookmarkRow>) {
	const write = (next: BookmarkRow): Promise<BookmarkRow> => {
		stored.set(next.lichessId, next);

		return Promise.resolve(next);
	};
	const table = {
		find: (lichessId: string) => Promise.resolve(stored.get(lichessId)),
		upsert: write,
	};

	return {
		list: vi.fn((_store: string) => Promise.resolve([...stored.values()])),
		upsert: vi.fn((_store: string, next: BookmarkRow) => write(next)),
		update: vi.fn(
			(_store: string, lichessId: string, change: (current: BookmarkRow) => BookmarkRow) =>
				updateStored(stored, lichessId, change),
		),
		transaction: vi.fn(
			(_stores: string[], _mode: string, work: (transaction: unknown) => Promise<unknown>) =>
				work({ table: () => table }),
		),
		delete: vi.fn((_store: string, lichessId: string) => {
			stored.delete(lichessId);

			return Promise.resolve();
		}),
	};
}

function remoteBookmarks(options: BookmarkHarnessOptions) {
	return {
		list: vi.fn((_route: string, _options: unknown) => Promise.resolve(options.remote ?? [])),
		upsert: vi.fn((_route: string, { path, params: { type, updatedAt } }: BookmarkWrite) =>
			Promise.resolve(remoteBookmark({ ...path, type, updatedAt })),
		),
		remove: vi.fn((_route: string, _request: unknown): Promise<void> => Promise.resolve()),
	};
}

export function configureBookmarks(options: BookmarkHarnessOptions = {}) {
	const stored = new Map((options.rows ?? []).map((stock) => [stock.lichessId, stock]));
	const local = localRepository(stored);
	const remote = remoteBookmarks(options);
	const attempts = {
		findNearestBefore: vi.fn(() =>
			Promise.resolve(
				undefined === options.nearestAttempt ? undefined : { uuid: options.nearestAttempt },
			),
		),
	};
	const isAuthenticated = signal(options.authenticated ?? true);

	TestBed.configureTestingModule({
		providers: [
			{ provide: PuzzleBookmarkRepository, useValue: local },
			{
				provide: ApiSdkService,
				useValue: {
					GET: { puzzleBookmark: remote.list },
					PUT: { puzzleBookmark: remote.upsert },
					DELETE: { puzzleBookmark: remote.remove },
				},
			},
			{ provide: PuzzleAttemptRepository, useValue: attempts },
			{ provide: SessionStore, useValue: { isAuthenticated } },
		],
	});

	return { stored, local, remote, attempts, session: isAuthenticated };
}
