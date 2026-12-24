import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { SessionStore } from '@app/store/session.store';
import {
	SERVER_GAME,
	configureGameDatabase,
	friendGameRow,
	liveGame,
	syncFriendGame,
} from '@app/testing/game.harness';
import { SaveFriendGamesUseCase } from '@app/use-case/save-friend-games.use-case';

function configure(userUuid: string | null) {
	const user = null === userUuid ? null : { uuid: userUuid, username: userUuid };

	configureGameDatabase([{ provide: SessionStore, useValue: { user: signal(user) } }]);

	return {
		save: TestBed.inject(SaveFriendGamesUseCase),
		repository: TestBed.inject(FriendGameRepository),
	};
}

describe('SaveFriendGamesUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('keeps nothing once the session is closed', async () => {
		const { save, repository } = configure(null);

		await save.execute([syncFriendGame()]);

		await expect(repository.count('friendGame')).resolves.toBe(0);
	});

	it('leaves out the ones still being played', async () => {
		const { save, repository } = configure('uuid-ada');

		await save.execute([liveGame({ uuid: 'ongoing' }), syncFriendGame()]);

		await expect(repository.list('friendGame')).resolves.toEqual([friendGameRow()]);
	});

	it('writes the same game only once', async () => {
		const { save, repository } = configure('uuid-bob');

		await save.execute([syncFriendGame()]);
		await save.execute([syncFriendGame()]);

		await expect(repository.count('friendGame')).resolves.toBe(1);
		await expect(repository.find('friendGame', SERVER_GAME)).resolves.toMatchObject({
			playerColor: 'black',
		});
	});
});
