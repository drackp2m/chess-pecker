import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import {
	UnansweredExploration,
	UnansweredMove,
} from '@app/repository/definition/friend-game-schema.interface';
import { FriendGameRepository } from '@app/repository/friend-game.repository';
import {
	GAME_UPDATED,
	SERVER_GAME,
	configureGameDatabase,
	friendGameRow,
	liveGameRow,
	seedFriendGames,
} from '@app/testing/game.harness';
import { KeepUnansweredPlayUseCase } from '@app/use-case/keep-unanswered-play.use-case';

const MOVE: UnansweredMove = { known: 0, move: 'e2e4', playedAt: GAME_UPDATED };

const EXPLORED: UnansweredExploration = { exploration: { at: 0, events: ['d2d4'] } };

function configure() {
	configureGameDatabase();

	return {
		keep: TestBed.inject(KeepUnansweredPlayUseCase),
		repository: TestBed.inject(FriendGameRepository),
	};
}

describe('KeepUnansweredPlayUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('keeps nothing of a game that is not on the device', async () => {
		const { keep, repository } = configure();

		await keep.execute(SERVER_GAME, { move: MOVE });

		await expect(repository.count('friendGame')).resolves.toBe(0);
	});

	it('keeps nothing of a game that is over', async () => {
		const { keep, repository } = configure();

		await seedFriendGames([friendGameRow()]);
		await keep.execute(SERVER_GAME, { move: MOVE });

		await expect(repository.list('friendGame')).resolves.toEqual([friendGameRow()]);
	});

	it('keeps it apart from what the server said', async () => {
		const { keep, repository } = configure();

		await seedFriendGames([liveGameRow()]);
		await keep.execute(SERVER_GAME, { move: MOVE });
		await keep.execute(SERVER_GAME, { explorations: [EXPLORED] });

		await expect(repository.list('friendGame')).resolves.toEqual([
			liveGameRow({ unanswered: { move: MOVE, explorations: [EXPLORED] } }),
		]);
	});

	it('leaves only the copy of the server once everything is answered', async () => {
		const { keep, repository } = configure();

		await seedFriendGames([liveGameRow({ unanswered: { move: MOVE, explorations: [] } })]);
		await keep.execute(SERVER_GAME, { move: null });

		await expect(repository.list('friendGame')).resolves.toEqual([liveGameRow()]);
	});
});
