import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { SERVER_GAME, configureGameDatabase, gameRow, seedGames } from '@app/testing/game.harness';
import { UpdateGameVisibilityUseCase } from '@app/use-case/update-game-visibility.use-case';

function configure() {
	const patch = vi.fn(() => Promise.resolve({ visibility: 'nobody' }));
	const repository = configureGameDatabase([
		{ provide: ApiSdkService, useValue: { PATCH: { game: patch } } },
	]);

	return { patch, repository, useCase: TestBed.inject(UpdateGameVisibilityUseCase) };
}

describe('UpdateGameVisibilityUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('sends the change for a game that is not on the device', async () => {
		const { useCase, patch } = configure();

		await expect(useCase.execute(SERVER_GAME, 'nobody')).resolves.toEqual({
			visibility: 'nobody',
		});
		expect(patch).toHaveBeenCalledWith('/:uuid/visibility', {
			path: { uuid: SERVER_GAME },
			params: { visibility: 'nobody' },
		});
	});

	it('sends the change under the uuid the server gave the game', async () => {
		const { useCase, patch, repository } = configure();

		await seedGames(repository, [gameRow({ uuid: SERVER_GAME })]);
		await useCase.execute('game-1', null);

		expect(patch).toHaveBeenCalledWith('/:uuid/visibility', {
			path: { uuid: SERVER_GAME },
			params: { visibility: null },
		});
	});
});
