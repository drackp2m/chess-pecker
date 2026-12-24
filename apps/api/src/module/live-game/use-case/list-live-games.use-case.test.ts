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

import { ListLiveGamesUseCase } from './list-live-games.use-case';

describe('ListLiveGamesUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ListLiveGamesUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ListLiveGamesUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		disconnectEverybody(module);
		seeded = await seedLiveGame(entityManager);
	});

	it('ends the ones whose time ran out and answers them once, already over', async () => {
		seeded = await seedLiveGame(entityManager, { createdAt: secondsAgo(601) });

		await expect(useCase.execute(seeded.white.uuid)).resolves.toMatchObject([
			{ uuid: seeded.uuid, status: 'over', termination: 'timeout' },
		]);
		expect(await findLiveGame(entityManager, seeded.uuid)).toMatchObject({
			status: 'over',
			termination: 'timeout',
		});
		await expect(useCase.execute(seeded.white.uuid)).resolves.toEqual([]);
	});

	it('refuses the variants that nobody answered in time', async () => {
		seeded = await seedLiveGame(entityManager, {
			record: ['e2e4', -1],
			elapsedMs: [1_000, 3_000],
			pendingVariant: 'd2d4',
			createdAt: secondsAgo(60),
		});

		await expect(useCase.execute(seeded.black.uuid)).resolves.toMatchObject([
			{ uuid: seeded.uuid, record: ['e2e4', -1, 1], status: 'playing' },
		]);
	});

	it('leaves the finished ones and those of others out', async () => {
		await expect(useCase.execute('stranger')).resolves.toEqual([]);

		seeded = await seedLiveGame(entityManager, {
			status: 'over',
			result: '1-0',
			termination: 'resignation',
		});

		await expect(useCase.execute(seeded.white.uuid)).resolves.toEqual([]);
	});

	it('lists the ones being played, whichever the side', async () => {
		const expected = [{ uuid: seeded.uuid, timeControl: '600' }];

		await expect(useCase.execute(seeded.white.uuid)).resolves.toMatchObject(expected);
		await expect(useCase.execute(seeded.black.uuid)).resolves.toMatchObject(expected);
	});
});
