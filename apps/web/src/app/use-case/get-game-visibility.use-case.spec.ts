import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GameRow } from '@app/repository/definition/game-schema.interface';
import { ApiSdkService } from '@app/service/api-sdk.service';
import {
	GAME_UPDATED,
	SERVER_GAME,
	configureGameDatabase,
	gameDetail,
	gameRow,
	seedGames,
} from '@app/testing/game.harness';
import { GetGameVisibilityUseCase } from '@app/use-case/get-game-visibility.use-case';

async function configure(rows: readonly GameRow[], answer: () => Promise<unknown>) {
	const get = vi.fn(answer);
	const repository = configureGameDatabase([
		{ provide: ApiSdkService, useValue: { GET: { game: get } } },
	]);

	await seedGames(repository, rows);

	return { get, useCase: TestBed.inject(GetGameVisibilityUseCase) };
}

describe('GetGameVisibilityUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('waits for a game that has not gone up yet, without asking the server', async () => {
		const { useCase, get } = await configure([gameRow()], () => Promise.resolve(gameDetail()));

		await expect(useCase.execute('game-1')).resolves.toEqual({ kind: 'waiting' });
		expect(get).not.toHaveBeenCalled();
	});

	it('has nothing to choose in a game the server refused', async () => {
		const { useCase } = await configure([gameRow({ rejectedAt: GAME_UPDATED })], () =>
			Promise.resolve(gameDetail()),
		);

		await expect(useCase.execute('game-1')).resolves.toEqual({ kind: 'unavailable' });
	});

	it('has nothing to choose in a game somebody else played', async () => {
		const { useCase } = await configure([], () => Promise.resolve(gameDetail()));

		await expect(useCase.execute(SERVER_GAME)).resolves.toEqual({ kind: 'unavailable' });
	});

	it('has nothing to choose when the server does not answer', async () => {
		const { useCase } = await configure([], () => Promise.reject(new Error('down')));

		await expect(useCase.execute(SERVER_GAME)).resolves.toEqual({ kind: 'unavailable' });
	});

	it('asks for the game by the uuid the server gave it', async () => {
		const { useCase, get } = await configure(
			[gameRow({ uuid: SERVER_GAME, syncedAt: GAME_UPDATED })],
			() => Promise.resolve(gameDetail({ visibility: null })),
		);

		await expect(useCase.execute('game-1')).resolves.toEqual({ kind: 'ready', visibility: null });
		expect(get).toHaveBeenCalledWith('/:uuid', { path: { uuid: SERVER_GAME }, query: {} });
	});
});
