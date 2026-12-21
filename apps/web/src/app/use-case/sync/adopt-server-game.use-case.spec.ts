import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { GameSyncClash, SyncGame } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncDiscard } from '@app/definition/sync-discard.type';
import { GameRow } from '@app/repository/definition/game-schema.interface';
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
import { AdoptServerGameUseCase } from '@app/use-case/sync/adopt-server-game.use-case';

const CLASH: GameSyncClash = { entity: 'game', clientRef: 'game-1', uuid: SERVER_GAME };

const THEIRS = syncGame({ record: ['d2d4'], moves: ['d2d4'] });

async function configure(games: readonly GameRow[], answer: () => Promise<SyncGame>) {
	vi.spyOn(console, 'error').mockImplementation(() => undefined);

	const get = vi.fn((_route: string, _request: unknown) => answer());
	const clashes = { report: vi.fn((_discard: SyncDiscard) => undefined) };
	const repository = configureGameDatabase([
		{ provide: ApiSdkService, useValue: { GET: { sync: get } } },
		{ provide: SyncClashStore, useValue: clashes },
	]);

	await seedGames(repository, games);

	return { get, clashes, repository, adopt: TestBed.inject(AdoptServerGameUseCase) };
}

describe('AdoptServerGameUseCase', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('keeps the game here as it was when the server one cannot be brought down', async () => {
		const { adopt, clashes, repository } = await configure([gameRow()], () =>
			Promise.reject(new HttpErrorResponse({ status: 0 })),
		);

		await expect(adopt.execute(CLASH)).resolves.toBe('unreachable');
		await expect(repository.find('game', 'game-1')).resolves.toEqual(gameRow());
		expect(clashes.report).not.toHaveBeenCalled();
	});

	it('asks the server for the game the clash names, without being cut by navigation', async () => {
		const { adopt, get } = await configure([gameRow()], () => Promise.resolve(THEIRS));

		await adopt.execute(CLASH);

		expect(get).toHaveBeenCalledWith('/game/:uuid', {
			path: { uuid: SERVER_GAME },
			cancellable: false,
		});
	});

	it('replaces the game here with the server one, keeping how it was looked at', async () => {
		const { adopt, repository } = await configure(
			[gameRow({ orientation: 'black', showAnalysis: true })],
			() => Promise.resolve(THEIRS),
		);

		await expect(adopt.execute(CLASH)).resolves.toBe('adopted');
		await expect(repository.find('game', 'game-1')).resolves.toBeUndefined();
		await expect(repository.find('game', SERVER_GAME)).resolves.toMatchObject({
			moves: ['d2d4'],
			orientation: 'black',
			showAnalysis: true,
			syncedAt: new Date(GAME_RECEIVED),
		});
		expect(await repository.find('game', SERVER_GAME)).not.toHaveProperty('pendingSince');
	});

	it('says which game lost its changes here, and since when it was played', async () => {
		const { adopt, clashes } = await configure([gameRow()], () => Promise.resolve(THEIRS));

		await adopt.execute(CLASH);

		expect(clashes.report).toHaveBeenCalledWith({ gameUuid: SERVER_GAME, startedAt: GAME_CREATED });
	});

	it('takes the server game in silence when all that was lost here were steps', async () => {
		const theirs = syncGame({ record: ['e2e4', 'e7e5', 'g1f3'], moves: ['e2e4', 'e7e5', 'g1f3'] });
		const { adopt, clashes, repository } = await configure(
			[gameRow({ record: ['e2e4', 'e7e5', -1] })],
			() => Promise.resolve(theirs),
		);

		await expect(adopt.execute(CLASH)).resolves.toBe('adopted');
		await expect(repository.find('game', SERVER_GAME)).resolves.toMatchObject({
			record: ['e2e4', 'e7e5', 'g1f3'],
		});
		expect(clashes.report).not.toHaveBeenCalled();
	});

	it('takes the server game in silence when there was none here to lose', async () => {
		const { adopt, clashes, repository } = await configure([], () => Promise.resolve(THEIRS));

		await expect(adopt.execute(CLASH)).resolves.toBe('adopted');
		await expect(repository.find('game', SERVER_GAME)).resolves.toBeDefined();
		expect(clashes.report).not.toHaveBeenCalled();
	});
});
