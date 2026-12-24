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

import { OfferDrawUseCase } from './offer-draw.use-case';

describe('OfferDrawUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: OfferDrawUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(OfferDrawUseCase, { strict: false });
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

	it('refuses to repeat an offer', async () => {
		await useCase.execute(seeded.white.uuid, seeded.uuid);

		await expect(useCase.execute(seeded.white.uuid, seeded.uuid)).resolves.toMatchObject({
			kind: 'refused',
			reason: 'too-soon',
		});
	});

	it('keeps the offer in the game', async () => {
		await useCase.execute(seeded.black.uuid, seeded.uuid);

		expect((await findLiveGame(entityManager, seeded.uuid)).drawOffer).toEqual({
			by: 'black',
			at: 0,
			status: 'pending',
		});
	});
});
