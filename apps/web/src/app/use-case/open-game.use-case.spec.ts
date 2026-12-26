import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { SyncStore } from '@app/store/sync.store';
import {
	GAME_UPDATED,
	SERVER_GAME,
	configureGameDatabase,
	friendGameRow,
	gameRow,
	liveGameRow,
	seedFriendGames,
	seedGames,
} from '@app/testing/game.harness';
import { OpenGameUseCase } from '@app/use-case/open-game.use-case';

const FRIEND_GAME = { uuid: 'friend-game' };

function configure(options: { isReady?: boolean; get?: () => Promise<unknown> } = {}) {
	const get = vi.fn(options.get ?? (() => Promise.resolve(FRIEND_GAME)));
	const whenReady = vi.fn(() => Promise.resolve());
	const repository = configureGameDatabase([
		{ provide: ApiSdkService, useValue: { GET: { game: get } } },
		{
			provide: SyncStore,
			useValue: { isReady: () => options.isReady ?? true, whenReady },
		},
	]);

	return { get, whenReady, repository, open: TestBed.inject(OpenGameUseCase) };
}

describe('OpenGameUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('opens nothing when the game is neither here nor within reach', async () => {
		const { open } = configure({ get: () => Promise.reject(new Error('not exists')) });

		await expect(open.execute('missing')).resolves.toBeUndefined();
	});

	it('opens a game of the device without asking the server', async () => {
		const { open, get, repository } = configure();

		await seedGames(repository, [gameRow()]);

		await expect(open.execute('game-1', 'position-1')).resolves.toMatchObject({
			kind: 'own',
			game: { uuid: 'game-1' },
		});
		expect(get).not.toHaveBeenCalled();
	});

	it('opens a finished game with a friend from the device, on the side played', async () => {
		const { open, get } = configure();

		await seedFriendGames([friendGameRow({ playerColor: 'black' })]);

		await expect(open.execute(SERVER_GAME)).resolves.toMatchObject({
			kind: 'seen',
			game: { uuid: SERVER_GAME, kind: 'friend', status: 'over' },
			playerColor: 'black',
			timing: { elapsedMs: [2_000, 5_000], nowMs: 5_000 },
		});
		expect(get).not.toHaveBeenCalled();
	});

	it('opens a game with a friend being played from its copy, saying when it is from', async () => {
		const { open, get } = configure();

		await seedFriendGames([liveGameRow({ record: ['e2e4'] })]);

		await expect(open.execute(SERVER_GAME)).resolves.toMatchObject({
			kind: 'seen',
			game: { uuid: SERVER_GAME, status: 'playing', record: ['e2e4'] },
			playerColor: 'white',
			savedAt: GAME_UPDATED,
		});
		expect(get).not.toHaveBeenCalled();
	});

	it('opens it with what the server has not answered yet', async () => {
		const { open } = configure();
		const unanswered = {
			move: { known: 0, move: 'e2e4', playedAt: GAME_UPDATED },
			explorations: [],
		};

		await seedFriendGames([liveGameRow({ unanswered })]);

		await expect(open.execute(SERVER_GAME)).resolves.toMatchObject({
			game: { record: [] },
			unanswered,
		});
	});

	it('waits for the first pass before taking a game for somebody else’s', async () => {
		const { open, get, whenReady, repository } = configure({ isReady: false });

		whenReady.mockImplementation(() => seedGames(repository, [gameRow()]));

		await expect(open.execute('game-1')).resolves.toMatchObject({ kind: 'own' });
		expect(get).not.toHaveBeenCalled();
	});

	it('asks for a game of somebody else through the link it was reached by', async () => {
		const { open, get } = configure();

		await expect(open.execute('friend-game', 'position-1')).resolves.toEqual({
			kind: 'seen',
			game: FRIEND_GAME,
			via: 'position-1',
		});
		expect(get).toHaveBeenCalledWith('/:uuid', {
			path: { uuid: 'friend-game' },
			query: { via: 'position-1' },
		});
	});
});
