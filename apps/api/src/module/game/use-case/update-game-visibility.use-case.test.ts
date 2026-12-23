import { EntityManager } from '@mikro-orm/core';
import type { EntityData } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { START_FEN } from '../../sync/test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';
import { Game } from '../game.entity';

import { UpdateGameVisibilityUseCase } from './update-game-visibility.use-case';

describe('UpdateGameVisibilityUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: UpdateGameVisibilityUseCase;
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
		useCase = module.get(UpdateGameVisibilityUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		rival = await seedUser(entityManager, 'rival');
	});

	async function exceptionsOf(uuid: string): Promise<unknown[]> {
		const game = await entityManager.fork().findOneOrFail(Game, { uuid });

		return [game.whiteVisibility, game.blackVisibility];
	}

	async function expectNotFound(viewer: User, uuid: string): Promise<void> {
		const updating = useCase.execute(viewer, uuid, { visibility: 'everyone' });

		await expect(updating).rejects.toThrow(NotFoundException);
		await expect(updating).rejects.toMatchObject({ response: { game: 'not exists' } });
	}

	it('answers not found for a game that does not exist', async () => {
		await expectNotFound(user, 'missing');
	});

	it('answers not found to somebody who did not play it, though they can see it', async () => {
		const uuid = await seedGame({ whiteVisibility: 'everyone' });

		await expectNotFound(await seedUser(entityManager, 'stranger'), uuid);

		expect(await exceptionsOf(uuid)).toStrictEqual(['everyone', null]);
	});

	it('answers not found for an imported game, which has no player of its own', async () => {
		await expectNotFound(user, await seedGame({ kind: 'imported', white: null, black: null }));
	});

	it('changes only the side of whoever asks', async () => {
		const uuid = await seedGame();

		expect(await useCase.execute(user, uuid, { visibility: 'nobody' })).toStrictEqual({
			visibility: 'nobody',
		});
		expect(await exceptionsOf(uuid)).toStrictEqual(['nobody', null]);

		await useCase.execute(rival, uuid, { visibility: 'everyone' });

		expect(await exceptionsOf(uuid)).toStrictEqual(['nobody', 'everyone']);
	});

	it('goes back to the profile with null', async () => {
		const uuid = await seedGame({ whiteVisibility: 'nobody', blackVisibility: 'nobody' });

		await useCase.execute(user, uuid, { visibility: null });

		expect(await exceptionsOf(uuid)).toStrictEqual([null, 'nobody']);
	});
});
