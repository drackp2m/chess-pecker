import type { OpenLiveGameRequest } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import {
	SeededLiveGame,
	disconnectEverybody,
	findLiveGame,
	secondsAgo,
	seedLiveGame,
} from '../test/live-game.fixture';

import { LiveGameVisitor, OpenLiveGameUseCase } from './open-live-game.use-case';

function visitor(userUuid: string): LiveGameVisitor {
	return { userUuid, socketId: `socket-of-${userUuid}` };
}

describe('OpenLiveGameUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: OpenLiveGameUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(OpenLiveGameUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		disconnectEverybody(module);
		seeded = await seedLiveGame(entityManager);
	});

	function opening(isWatching = true): OpenLiveGameRequest {
		return { uuid: seeded.uuid, isWatching };
	}

	it('answers not found to anybody else', async () => {
		await expect(useCase.execute(visitor('stranger'), opening())).resolves.toEqual({
			kind: 'refused',
			reason: 'not-found',
		});
	});

	it('ends a game whose time ran out while nobody was looking', async () => {
		seeded = await seedLiveGame(entityManager, {
			record: ['e2e4'],
			elapsedMs: [1_000],
			createdAt: secondsAgo(700),
		});

		await expect(useCase.execute(visitor(seeded.white.uuid), opening())).resolves.toMatchObject({
			kind: 'done',
			game: { status: 'over', result: '1-0', termination: 'timeout' },
		});
	});

	it('refuses a variant that nobody answered in time, and the game goes on', async () => {
		seeded = await seedLiveGame(entityManager, {
			record: ['e2e4', -1],
			elapsedMs: [1_000, 3_000],
			pendingVariant: 'd2d4',
			createdAt: secondsAgo(60),
		});

		await expect(useCase.execute(visitor(seeded.white.uuid), opening())).resolves.toMatchObject({
			kind: 'done',
			game: { record: ['e2e4', -1, 1], elapsedMs: [1_000, 3_000, 18_000], status: 'playing' },
		});
		expect(await findLiveGame(entityManager, seeded.uuid)).toMatchObject({
			record: ['e2e4', -1, 1],
			pendingVariant: null,
		});
	});

	it('shows the game to both players', async () => {
		for (const { uuid } of [seeded.white, seeded.black]) {
			await expect(useCase.execute(visitor(uuid), opening())).resolves.toMatchObject({
				kind: 'done',
				game: {
					uuid: seeded.uuid,
					white: { uuid: seeded.white.uuid },
					black: { username: 'rival' },
					status: 'playing',
				},
			});
		}
	});

	it('tells who is in the game and who is still missing', async () => {
		await expect(useCase.execute(visitor(seeded.white.uuid), opening())).resolves.toMatchObject({
			game: { presence: { white: { state: 'here' }, black: { state: 'offline' } } },
		});
		await expect(useCase.execute(visitor(seeded.black.uuid), opening())).resolves.toMatchObject({
			game: { presence: { white: { state: 'here' }, black: { state: 'here' } } },
		});
	});

	it('does not count as being there while the game is out of sight', async () => {
		await useCase.execute(visitor(seeded.white.uuid), opening());

		await expect(
			useCase.execute(visitor(seeded.white.uuid), opening(false)),
		).resolves.toMatchObject({
			kind: 'done',
			game: { presence: { white: { state: 'offline' } } },
		});
	});
});
