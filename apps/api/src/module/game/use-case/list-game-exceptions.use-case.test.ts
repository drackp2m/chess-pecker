import { EntityManager } from '@mikro-orm/core';
import type { EntityData } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { START_FEN } from '../../sync/test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';
import { Game } from '../game.entity';

import { ListGameExceptionsUseCase } from './list-game-exceptions.use-case';

describe('ListGameExceptionsUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ListGameExceptionsUseCase;
	let user: User;
	let rival: User;

	async function seedGame(over: EntityData<Game> = {}): Promise<string> {
		const game = new Game({
			owner: user,
			kind: 'friend',
			white: user,
			black: rival,
			status: 'playing',
			startFen: START_FEN,
			record: ['e2e4', 'e7e5'],
			...over,
		});

		await entityManager.fork().persist(game).flush();

		return game.uuid;
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ListGameExceptionsUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		rival = await seedUser(entityManager, 'rival');
	});

	it('lists nothing when every game follows the profile', async () => {
		await seedGame();

		expect(await useCase.execute(user, {})).toStrictEqual({ items: [], hasMore: false, total: 0 });
	});

	it('leaves out the exceptions of the other player and the games of other people', async () => {
		await seedGame({ blackVisibility: 'nobody' });
		await seedGame({ owner: rival, white: rival, black: null, whiteVisibility: 'nobody' });

		expect((await useCase.execute(user, {})).total).toBe(0);
	});

	it('pages from the newest and counts them all', async () => {
		const first = new Date('2026-12-01T09:00:00.000Z');
		const second = new Date('2026-12-02T09:00:00.000Z');
		const old = await seedGame({ createdAt: first, whiteVisibility: 'nobody' });
		const recent = await seedGame({ createdAt: second, whiteVisibility: 'everyone' });
		const newest = await useCase.execute(user, { limit: 1 });
		const rest = await useCase.execute(user, { limit: 1, before: second, beforeUuid: recent });

		expect(newest).toMatchObject({ items: [{ uuid: recent }], hasMore: true, total: 2 });
		expect(rest).toMatchObject({ items: [{ uuid: old }], hasMore: false, total: 2 });
	});

	it('lists the exceptions in either color, with their level', async () => {
		const white = await seedGame({
			createdAt: new Date('2026-12-02T09:00:00.000Z'),
			whiteVisibility: 'nobody',
			blackVisibility: 'everyone',
		});
		const black = await seedGame({
			createdAt: new Date('2026-12-01T09:00:00.000Z'),
			white: rival,
			black: user,
			blackVisibility: 'friends',
		});

		expect((await useCase.execute(user, {})).items).toMatchObject([
			{ uuid: white, visibility: 'nobody' },
			{ uuid: black, visibility: 'friends' },
		]);
	});
});
