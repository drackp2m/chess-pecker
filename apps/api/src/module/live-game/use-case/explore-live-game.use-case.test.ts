import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { SocketGateway } from '../../socket/socket.gateway';
import {
	SeededLiveGame,
	disconnectEverybody,
	findLiveGame,
	seedLiveGame,
} from '../test/live-game.fixture';

import { ExploreLiveGameUseCase } from './explore-live-game.use-case';
import { ListLiveGamesUseCase } from './list-live-games.use-case';

const EXPLORED = { index: 0, exploration: { at: 1, events: ['c7c5', -1] } };

describe('ExploreLiveGameUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ExploreLiveGameUseCase;
	let seeded: SeededLiveGame;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ExploreLiveGameUseCase, { strict: false });
	});

	afterAll(async () => {
		vi.restoreAllMocks();
		await module.close();
	});

	beforeEach(async () => {
		vi.restoreAllMocks();
		disconnectEverybody(module);
		seeded = await seedLiveGame(entityManager, { record: ['e2e4'], elapsedMs: [0] });
	});

	it('answers not found to anybody else', async () => {
		await expect(useCase.execute('stranger', { uuid: seeded.uuid, ...EXPLORED })).resolves.toEqual({
			kind: 'refused',
			reason: 'not-found',
		});
	});

	it('keeps nothing once the game is over', async () => {
		seeded = await seedLiveGame(entityManager, {
			status: 'over',
			result: '1-0',
			termination: 'resignation',
		});

		await expect(
			useCase.execute(seeded.white.uuid, { uuid: seeded.uuid, ...EXPLORED }),
		).resolves.toMatchObject({ kind: 'refused', reason: 'over' });
		expect((await findLiveGame(entityManager, seeded.uuid)).explorations).toBeNull();
	});

	it('keeps what a player explores and shows it to nobody else', async () => {
		await expect(
			useCase.execute(seeded.white.uuid, { uuid: seeded.uuid, ...EXPLORED }),
		).resolves.toMatchObject({ kind: 'done', game: { explorations: [EXPLORED.exploration] } });

		const list = module.get(ListLiveGamesUseCase, { strict: false });

		await expect(list.execute(seeded.black.uuid)).resolves.toMatchObject([{ explorations: [] }]);
		await expect(list.execute(seeded.white.uuid)).resolves.toMatchObject([
			{ explorations: [EXPLORED.exploration] },
		]);
		expect((await findLiveGame(entityManager, seeded.uuid)).explorations).toEqual([
			{ color: 'white', ...EXPLORED.exploration },
		]);
	});

	it('tells nobody that a player explores', async () => {
		const toUser = vi.spyOn(module.get(SocketGateway, { strict: false }), 'toUser');

		await useCase.execute(seeded.white.uuid, { uuid: seeded.uuid, ...EXPLORED });

		expect(toUser).not.toHaveBeenCalled();
	});
});
