import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import {
	SeededLiveGame,
	disconnectEverybody,
	findLiveGame,
	seedLiveGame,
} from '../test/live-game.fixture';

import { ResignLiveGameUseCase } from './resign-live-game.use-case';

describe('ResignLiveGameUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ResignLiveGameUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ResignLiveGameUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		disconnectEverybody(module);
		seeded = await seedLiveGame(entityManager);
	});

	it('answers not found to anybody else', async () => {
		await expect(useCase.execute('stranger', seeded.uuid)).resolves.toEqual({
			kind: 'refused',
			reason: 'not-found',
		});
	});

	it('refuses once the game is over', async () => {
		await useCase.execute(seeded.black.uuid, seeded.uuid);

		await expect(useCase.execute(seeded.white.uuid, seeded.uuid)).resolves.toMatchObject({
			kind: 'refused',
			reason: 'over',
		});
		expect((await findLiveGame(entityManager, seeded.uuid)).result).toBe('1-0');
	});

	it('gives the game to the other one, even out of turn', async () => {
		await expect(useCase.execute(seeded.black.uuid, seeded.uuid)).resolves.toMatchObject({
			kind: 'done',
			game: { status: 'over', result: '1-0', termination: 'resignation' },
		});
	});
});
