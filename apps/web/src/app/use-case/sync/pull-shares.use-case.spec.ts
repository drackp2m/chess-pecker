import { TestBed } from '@angular/core/testing';
import type { PuzzleShare, SyncEntitySummary } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncCursorRow } from '@app/repository/definition/sync-cursor-schema.interface';
import { PuzzleShareRepository } from '@app/repository/puzzle-share.repository';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PullSharesUseCase } from '@app/use-case/sync/pull-shares.use-case';

const PAGE_SIZE = 50;

const STAMP = '2026-08-18T09:00:00.000Z';

const LATER = '2026-08-18T10:00:00.000Z';

interface Options {
	readonly cursor?: SyncCursorRow;
	readonly pages?: readonly (readonly PuzzleShare[])[];
}

function share(uuid: string, updatedAt: string): PuzzleShare {
	return {
		uuid,
		lichessId: 'abcde',
		message: null,
		sender: { user: { uuid: 'user-1', username: 'sender' }, result: null },
		recipients: [],
		createdAt: STAMP,
		updatedAt,
	};
}

function fullPage(updatedAt: string): readonly PuzzleShare[] {
	return Array.from({ length: PAGE_SIZE }, (_, index) =>
		share(`share-${index.toString()}`, updatedAt),
	);
}

function cursorRow(cursor: string | null, count: number): SyncCursorRow {
	return { key: 'share', cursor, count, updatedAt: new Date(STAMP) };
}

function configure(options: Options = {}) {
	const pages = [...(options.pages ?? [])];
	const feed = vi.fn((_route: string, _request: unknown) => Promise.resolve(pages.shift() ?? []));
	const shares = { upsertMany: vi.fn((_store: string, _rows: unknown[]) => Promise.resolve()) };
	const cursors = {
		find: vi.fn((_store: string, _key: string) => Promise.resolve(options.cursor)),
		upsertCursor: vi.fn((_key: string, _state: unknown) => Promise.resolve()),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { puzzleShare: feed } } },
			{ provide: PuzzleShareRepository, useValue: shares },
			{ provide: SyncCursorRepository, useValue: cursors },
		],
	});

	return { feed, shares, cursors, useCase: TestBed.inject(PullSharesUseCase) };
}

function summary(cursor: string | null, count: number): SyncEntitySummary {
	return { cursor, count };
}

describe('PullSharesUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('lets a page that fails reach the caller without moving the cursor', async () => {
		const { feed, cursors, useCase } = configure();

		feed.mockRejectedValueOnce(new Error('offline'));

		await expect(useCase.execute(summary(STAMP, 1))).rejects.toThrow('offline');
		expect(cursors.upsertCursor).not.toHaveBeenCalled();
	});

	it('makes no trip when the account has sent nothing', async () => {
		const { feed, cursors, useCase } = configure();

		await useCase.execute(summary(null, 0));

		expect(feed).not.toHaveBeenCalled();
		expect(cursors.upsertCursor).not.toHaveBeenCalled();
	});

	it('makes no trip when stamp and count match the copy', async () => {
		const { feed, cursors, useCase } = configure({ cursor: cursorRow(STAMP, 3) });

		await useCase.execute(summary(STAMP, 3));

		expect(feed).not.toHaveBeenCalled();
		expect(cursors.upsertCursor).not.toHaveBeenCalled();
	});

	it('walks the feed from where the copy stopped and moves the cursor to the summary', async () => {
		const { feed, shares, cursors, useCase } = configure({
			cursor: cursorRow(STAMP, 1),
			pages: [[share('share-1', STAMP), share('share-2', LATER)]],
		});

		await useCase.execute(summary(LATER, 2));

		expect(feed).toHaveBeenCalledWith('/sent', {
			query: { since: STAMP, limit: PAGE_SIZE },
			cancellable: false,
		});
		expect(shares.upsertMany).toHaveBeenCalledWith('share', [
			expect.objectContaining({ uuid: 'share-1', updatedAt: new Date(STAMP) }),
			expect.objectContaining({ uuid: 'share-2', updatedAt: new Date(LATER) }),
		]);
		expect(cursors.upsertCursor).toHaveBeenCalledWith('share', { cursor: LATER, count: 2 });
	});

	it('asks for the next page from the stamp the last one ended on', async () => {
		const { feed, useCase } = configure({ pages: [fullPage(STAMP), [share('last', LATER)]] });

		await useCase.execute(summary(LATER, PAGE_SIZE + 1));

		expect(feed).toHaveBeenCalledTimes(2);
		expect(feed).toHaveBeenLastCalledWith('/sent', {
			query: { since: STAMP, limit: PAGE_SIZE },
			cancellable: false,
		});
	});

	it('stops on a full page that ends on the stamp it started from', async () => {
		const { feed, useCase } = configure({
			cursor: cursorRow(STAMP, 1),
			pages: [fullPage(STAMP), fullPage(STAMP)],
		});

		await useCase.execute(summary(LATER, PAGE_SIZE + 1));

		expect(feed).toHaveBeenCalledTimes(1);
	});
});
