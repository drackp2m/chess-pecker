import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { seedLineage } from '../../lineage/test/lineage.fixture';
import { block, relate, setProfile } from '../../privacy/test/relation.fixture';
import { SyncModule } from '../../sync/sync.module';
import { AFTER_E4_E5, gameNode } from '../../sync/test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { PushGamesUseCase } from '../../sync/use-case/push-games.use-case';
import { User } from '../../user/user.entity';
import { Game } from '../game.entity';

import { GetGameUseCase } from './get-game.use-case';

describe('GetGameUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: GetGameUseCase;
	let pushGamesUseCase: PushGamesUseCase;
	let user: User;
	let owner: User;
	let uuid: string;

	async function expectNotFound(viewer: User, game: string, via?: string): Promise<void> {
		const getting = useCase.execute(viewer, game, via);

		await expect(getting).rejects.toThrow(NotFoundException);
		await expect(getting).rejects.toMatchObject({ response: { game: 'not exists' } });
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(GetGameUseCase, { strict: false });
		pushGamesUseCase = module.get(PushGamesUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		owner = await seedUser(entityManager, 'owner');

		const node = gameNode();
		const { uuids } = await pushGamesUseCase.execute(owner, { games: [node] });

		uuid = uuids[node.clientRef] ?? '';
	});

	it('answers not found for a game that does not exist', async () => {
		await expectNotFound(user, 'missing');
	});

	it('answers a stranger the same as if it did not exist', async () => {
		await expectNotFound(user, uuid);
	});

	it('answers not found to somebody blocked, though everyone can see it', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'everyone' });
		await block(entityManager, owner, user);

		await expectNotFound(user, uuid);
	});

	it('puts the exception of the game before the profile', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'everyone' });
		await entityManager.fork().nativeUpdate(Game, { uuid }, { whiteVisibility: 'nobody' });

		await expectNotFound(user, uuid);
	});

	it('answers not found through a link that does not lead to it', async () => {
		const { secondPosition } = await seedLineage(entityManager, owner);

		await expectNotFound(user, uuid, secondPosition);
	});

	it('shows a stranger the game through a link that leads to it, without names', async () => {
		const { secondGame, secondPosition } = await seedLineage(entityManager, owner);

		expect(await useCase.execute(user, secondGame, secondPosition)).toMatchObject({
			uuid: secondGame,
			startFen: AFTER_E4_E5,
			white: { kind: 'anonymous' },
		});
	});

	it('shows the game to a friend, by default', async () => {
		await relate(entityManager, owner, user);

		expect(await useCase.execute(user, uuid)).toMatchObject({
			uuid,
			white: { kind: 'user', user: { uuid: owner.uuid, username: 'owner' } },
			black: { kind: 'label', label: null },
			record: ['e2e4', 'e7e5'],
		});
	});

	it('shows the game to its player, though nobody else can see it', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'nobody' });

		expect((await useCase.execute(owner, uuid)).uuid).toBe(uuid);
	});
});
