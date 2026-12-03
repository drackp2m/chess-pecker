import { TestBed } from '@angular/core/testing';
import type { SyncEntitySummary, SyncGame } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncDiscard } from '@app/definition/sync-discard.type';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { SyncCursorRow } from '@app/repository/definition/sync-cursor-schema.interface';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncClashStore } from '@app/store/sync-clash.store';
import {
	GAME_CREATED,
	GAME_RECEIVED,
	SERVER_GAME,
	configureGameDatabase,
	gameRow,
	seedGames,
	syncGame,
} from '@app/testing/game.harness';
import { PullGamesUseCase } from '@app/use-case/sync/pull-games.use-case';

const PAGE_SIZE = 200;

const STAMP = '2026-12-01T09:00:00.000Z';

const SUMMARY: SyncEntitySummary = { cursor: GAME_RECEIVED, count: 1 };

interface Options {
	readonly cursor?: SyncCursorRow;
	readonly games?: readonly GameRow[];
	readonly pages?: readonly (readonly SyncGame[])[];
}

function fullPage(): readonly SyncGame[] {
	return Array.from({ length: PAGE_SIZE }, (_, index) =>
		syncGame({ uuid: `server-${index.toString()}`, clientRef: `ref-${index.toString()}` }),
	);
}

async function configure(options: Options = {}) {
	const pages = [...(options.pages ?? [[syncGame()]])];
	const feed = vi.fn((_route: string, _request: unknown) => Promise.resolve(pages.shift() ?? []));
	const cursors = {
		find: vi.fn((_store: string, _key: string) => Promise.resolve(options.cursor)),
		upsertCursor: vi.fn((_key: string, _state: unknown) => Promise.resolve()),
	};
	const clashes = { report: vi.fn((_discard: SyncDiscard) => undefined) };
	const repository = configureGameDatabase([
		{ provide: ApiSdkService, useValue: { GET: { sync: feed } } },
		{ provide: SyncCursorRepository, useValue: cursors },
		{ provide: SyncClashStore, useValue: clashes },
	]);

	await seedGames(repository, options.games ?? []);

	return { feed, cursors, clashes, repository, pull: TestBed.inject(PullGamesUseCase) };
}

describe('PullGamesUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('asks for nothing when the account has no games', async () => {
		const { pull, feed } = await configure();

		await pull.execute({ cursor: null, count: 0 });

		expect(feed).not.toHaveBeenCalled();
	});

	it('asks for nothing when the copy already matches the summary', async () => {
		const { pull, feed } = await configure({
			cursor: { key: 'game', ...SUMMARY, updatedAt: GAME_CREATED },
		});

		await pull.execute(SUMMARY);

		expect(feed).not.toHaveBeenCalled();
	});

	it('lets a page that fails reach the caller without taking the summary as reached', async () => {
		const { pull, feed, cursors } = await configure();

		feed.mockRejectedValueOnce(new Error('offline'));

		await expect(pull.execute(SUMMARY)).rejects.toThrow('offline');
		expect(cursors.upsertCursor).not.toHaveBeenCalled();
	});

	it('walks from where the copy stopped, page after page by stamp and uuid', async () => {
		const page = fullPage();
		const { pull, feed } = await configure({
			cursor: { key: 'game', cursor: STAMP, count: 0, updatedAt: GAME_CREATED },
			pages: [page, []],
		});

		await pull.execute(SUMMARY);

		expect(feed.mock.calls.map(([, request]) => request)).toEqual([
			{ query: { since: STAMP, limit: PAGE_SIZE }, cancellable: false },
			{
				query: { since: GAME_RECEIVED, after: page.at(-1)?.uuid, limit: PAGE_SIZE },
				cancellable: false,
			},
		]);
	});

	it('keeps the last page it wrote when the walk is cut mid-way', async () => {
		const { pull, feed, cursors } = await configure({ pages: [fullPage()] });

		feed.mockResolvedValueOnce(fullPage()).mockRejectedValueOnce(new Error('offline'));

		await expect(pull.execute(SUMMARY)).rejects.toThrow('offline');
		expect(cursors.upsertCursor).toHaveBeenCalledExactlyOnceWith('game', { cursor: GAME_RECEIVED });
	});

	it('takes the summary as reached once the walk ends', async () => {
		const { pull, cursors } = await configure();

		await pull.execute(SUMMARY);

		expect(cursors.upsertCursor).toHaveBeenLastCalledWith('game', SUMMARY);
	});

	it('writes a game it did not have, sealed', async () => {
		const { pull, repository } = await configure();

		await pull.execute(SUMMARY);

		await expect(repository.find('game', SERVER_GAME)).resolves.toMatchObject({
			clientRef: 'game-1',
			orientation: 'white',
			syncedAt: new Date(GAME_RECEIVED),
		});
	});

	it('overwrites a game not waiting to go up, keeping how it was looked at', async () => {
		const { pendingSince: _pending, ...synced } = gameRow({
			uuid: SERVER_GAME,
			orientation: 'black',
			showAnalysis: true,
		});
		const { pull, repository } = await configure({
			games: [synced],
			pages: [[syncGame({ record: ['e2e4', 'e7e5', 'g1f3'], moves: ['e2e4', 'e7e5', 'g1f3'] })]],
		});

		await pull.execute(SUMMARY);

		await expect(repository.find('game', SERVER_GAME)).resolves.toMatchObject({
			moves: ['e2e4', 'e7e5', 'g1f3'],
			orientation: 'black',
			showAnalysis: true,
		});
	});

	it('keeps a game that is ahead here, still waiting to go up', async () => {
		const ahead = gameRow({ record: ['e2e4', 'e7e5', 'g1f3'], moves: ['e2e4', 'e7e5', 'g1f3'] });
		const { pull, repository } = await configure({ games: [ahead] });

		await pull.execute(SUMMARY);

		await expect(repository.find('game', 'game-1')).resolves.toEqual(ahead);
		await expect(repository.find('game', SERVER_GAME)).resolves.toBeUndefined();
	});

	it('takes the server game, under its uuid, when it is as far as the one here', async () => {
		const { pull, repository, clashes } = await configure({ games: [gameRow()] });

		await pull.execute(SUMMARY);

		await expect(repository.find('game', 'game-1')).resolves.toBeUndefined();
		expect(await repository.find('game', SERVER_GAME)).not.toHaveProperty('pendingSince');
		expect(clashes.report).not.toHaveBeenCalled();
	});

	it('adopts the server game when the two went separate ways, and says so', async () => {
		const { pull, repository, clashes } = await configure({
			games: [gameRow({ record: ['d2d4'], moves: ['d2d4'] })],
		});

		await pull.execute(SUMMARY);

		await expect(repository.find('game', SERVER_GAME)).resolves.toMatchObject({
			moves: ['e2e4', 'e7e5'],
		});
		expect(clashes.report).toHaveBeenCalledWith({ gameUuid: SERVER_GAME, startedAt: GAME_CREATED });
	});
});
