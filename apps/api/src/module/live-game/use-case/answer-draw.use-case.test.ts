import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { SeededLiveGame, disconnectEverybody, seedLiveGame } from '../test/live-game.fixture';

import { AnswerDrawUseCase } from './answer-draw.use-case';

describe('AnswerDrawUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: AnswerDrawUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(AnswerDrawUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		disconnectEverybody(module);
		seeded = await seedLiveGame(entityManager, {
			drawOffer: { by: 'white', at: 0, status: 'pending' },
		});
	});

	it('answers not found to anybody else', async () => {
		await expect(
			useCase.execute('stranger', { uuid: seeded.uuid, isAccepted: true }),
		).resolves.toEqual({ kind: 'refused', reason: 'not-found' });
	});

	it('refuses to answer its own offer', async () => {
		await expect(
			useCase.execute(seeded.white.uuid, { uuid: seeded.uuid, isAccepted: true }),
		).resolves.toMatchObject({ kind: 'refused', reason: 'no-offer' });
	});

	it('goes on when the draw is declined', async () => {
		await expect(
			useCase.execute(seeded.black.uuid, { uuid: seeded.uuid, isAccepted: false }),
		).resolves.toMatchObject({
			kind: 'done',
			game: { status: 'playing', drawOffer: { by: 'white', status: 'declined' } },
		});
	});

	it('ends the game when the draw is accepted', async () => {
		await expect(
			useCase.execute(seeded.black.uuid, { uuid: seeded.uuid, isAccepted: true }),
		).resolves.toMatchObject({
			kind: 'done',
			game: { status: 'over', result: '1/2-1/2', termination: 'agreement', drawOffer: null },
		});
	});
});
