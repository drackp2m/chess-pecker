import type { EntityData } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { Game } from '../../game/game.entity';
import { SocketGateway } from '../../socket/socket.gateway';
import { START_FEN } from '../../sync/test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';

export interface SeededLiveGame {
	readonly uuid: string;
	readonly white: User;
	readonly black: User;
}

export function disconnectEverybody(module: TestingModule): void {
	vi.spyOn(module.get(SocketGateway, { strict: false }), 'isOnline').mockReturnValue(false);
}

export function secondsAgo(seconds: number): Date {
	return new Date(Date.now() - seconds * 1_000);
}

export async function seedLiveGame(
	entityManager: EntityManager,
	over: EntityData<Game> = {},
): Promise<SeededLiveGame> {
	const white = await resetTrainingFixtures(entityManager);
	const black = await seedUser(entityManager, 'rival');
	const game = new Game({
		kind: 'friend',
		owner: white,
		white,
		black,
		startFen: START_FEN,
		timeControl: '600',
		record: [],
		elapsedMs: [],
		status: 'playing',
		...over,
	});

	await entityManager.fork().persist(game).flush();

	return { uuid: game.uuid, white, black };
}

export async function findLiveGame(entityManager: EntityManager, uuid: string): Promise<Game> {
	return entityManager.fork().findOneOrFail(Game, { uuid });
}
