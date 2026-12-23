import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { SeededLiveGame, secondsAgo, seedLiveGame } from '../test/live-game.fixture';

import { OpenLiveGameUseCase } from './open-live-game.use-case';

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
		seeded = await seedLiveGame(entityManager);
	});

	it('answers not found to anybody else', async () => {
		await expect(useCase.execute('stranger', seeded.uuid)).resolves.toEqual({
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

		await expect(useCase.execute(seeded.white.uuid, seeded.uuid)).resolves.toMatchObject({
			kind: 'done',
			game: { status: 'over', result: '1-0', termination: 'timeout' },
		});
	});

	it('shows the game to both players', async () => {
		for (const { uuid } of [seeded.white, seeded.black]) {
			await expect(useCase.execute(uuid, seeded.uuid)).resolves.toMatchObject({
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
});
