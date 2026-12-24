import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { LiveGamePresenceService } from '../live-game-presence.service';
import {
	SeededLiveGame,
	disconnectEverybody,
	findLiveGame,
	secondsAgo,
	seedLiveGame,
} from '../test/live-game.fixture';

import { ClaimLiveGameUseCase } from './claim-live-game.use-case';

describe('ClaimLiveGameUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ClaimLiveGameUseCase;
	let presence: LiveGamePresenceService;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ClaimLiveGameUseCase, { strict: false });
		presence = module.get(LiveGamePresenceService, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		disconnectEverybody(module);
		seeded = await seedLiveGame(entityManager, {
			record: ['e2e4'],
			elapsedMs: [1_000],
			createdAt: secondsAgo(200),
		});
	});

	it('answers not found to anybody else', async () => {
		await expect(useCase.execute('stranger', seeded.uuid)).resolves.toEqual({
			kind: 'refused',
			reason: 'not-found',
		});
	});

	it('refuses while the rival still has time to come back', async () => {
		await blackLeft(30);

		await expect(useCase.execute(seeded.white.uuid, seeded.uuid)).resolves.toMatchObject({
			kind: 'refused',
			reason: 'not-claimable',
		});
	});

	it('refuses when the rival has just come back', async () => {
		await blackLeft(90);
		presence.enter(seeded.uuid, 'socket-of-black', seeded.black.uuid);

		await expect(useCase.execute(seeded.white.uuid, seeded.uuid)).resolves.toMatchObject({
			kind: 'refused',
			reason: 'not-claimable',
		});
	});

	it('gives the game to whoever stayed', async () => {
		await blackLeft(90);

		await expect(useCase.execute(seeded.white.uuid, seeded.uuid)).resolves.toMatchObject({
			kind: 'done',
			game: { status: 'over', result: '1-0', termination: 'abandonment' },
		});
	});

	async function blackLeft(seconds: number): Promise<void> {
		const game = await findLiveGame(entityManager, seeded.uuid);

		presence.enter(seeded.uuid, 'socket-of-white', seeded.white.uuid);
		vi.spyOn(Date, 'now').mockReturnValueOnce(secondsAgo(seconds).getTime());
		presence.watch(game);
	}
});
