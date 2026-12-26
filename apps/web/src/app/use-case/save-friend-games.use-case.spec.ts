import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { UnansweredPlay } from '@app/repository/definition/friend-game-schema.interface';
import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { SessionStore } from '@app/store/session.store';
import {
	GAME_UPDATED,
	SERVER_GAME,
	configureGameDatabase,
	friendGameRow,
	liveGame,
	liveGameRow,
	seedFriendGames,
	syncFriendGame,
} from '@app/testing/game.harness';
import { SaveFriendGamesUseCase } from '@app/use-case/save-friend-games.use-case';

const UNANSWERED: UnansweredPlay = {
	move: { known: 0, move: 'e2e4', playedAt: GAME_UPDATED },
	explorations: [],
};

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

		await save.execute([syncFriendGame(), liveGame({ uuid: 'ongoing' })]);

		await expect(repository.count('friendGame')).resolves.toBe(0);
	});

	it('keeps the ones still being played with when they were kept', async () => {
		const { save, repository } = configure('uuid-ada');

		await save.execute([liveGame()]);

		await expect(repository.list('friendGame')).resolves.toEqual([
			liveGameRow({ savedAt: expect.any(Date) as Date }),
		]);
	});

	it('does not play again a game that is known to be over', async () => {
		const { save, repository } = configure('uuid-ada');

		await seedFriendGames([friendGameRow()]);
		await save.execute([liveGame({ record: ['e2e4', 'e7e5', 'g1f3'] })]);

		await expect(repository.list('friendGame')).resolves.toEqual([friendGameRow()]);
	});

	it('does not go back to an older state of the game', async () => {
		const { save, repository } = configure('uuid-ada');
		const known = liveGameRow({ record: ['e2e4', 'e7e5'] });

		await seedFriendGames([known]);
		await save.execute([liveGame({ record: ['e2e4'], elapsedMs: [2_000] })]);

		await expect(repository.list('friendGame')).resolves.toEqual([known]);
	});

	it('takes what the server says without losing what it has not answered', async () => {
		const { save, repository } = configure('uuid-ada');

		await seedFriendGames([liveGameRow({ unanswered: UNANSWERED })]);
		await save.execute([liveGame({ nowMs: 9_000 })]);

		await expect(repository.find('friendGame', SERVER_GAME)).resolves.toMatchObject({
			record: [],
			nowMs: 9_000,
			unanswered: UNANSWERED,
		});
	});

	it('forgets what was left without an answer when the game ends', async () => {
		const { save, repository } = configure('uuid-ada');

		await seedFriendGames([liveGameRow({ unanswered: UNANSWERED })]);
		await save.execute([syncFriendGame()]);

		await expect(repository.list('friendGame')).resolves.toEqual([friendGameRow()]);
	});

	it('replaces the copy of a game when it ends', async () => {
		const { save, repository } = configure('uuid-ada');

		await seedFriendGames([liveGameRow({ record: ['e2e4'] })]);
		await save.execute([syncFriendGame()]);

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
