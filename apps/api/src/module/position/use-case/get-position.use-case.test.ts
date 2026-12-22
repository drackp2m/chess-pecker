import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { seedLineage } from '../../lineage/test/lineage.fixture';
import { block, relate, setProfile } from '../../privacy/test/relation.fixture';
import { SyncModule } from '../../sync/sync.module';
import { AFTER_E4_E5, positionNode } from '../../sync/test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { PushPositionsUseCase } from '../../sync/use-case/push-positions.use-case';
import { User } from '../../user/user.entity';
import { Position } from '../position.entity';

import { GetPositionUseCase } from './get-position.use-case';

describe('GetPositionUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: GetPositionUseCase;
	let pushPositionsUseCase: PushPositionsUseCase;
	let user: User;
	let owner: User;
	let uuid: string;

	const node = positionNode({ title: 'Italiana' });

	async function expectNotFound(viewer: User, position: string, via?: string): Promise<void> {
		const getting = useCase.execute(viewer, position, via);

		await expect(getting).rejects.toThrow(NotFoundException);
		await expect(getting).rejects.toMatchObject({ response: { position: 'not exists' } });
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(GetPositionUseCase, { strict: false });
		pushPositionsUseCase = module.get(PushPositionsUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		owner = await seedUser(entityManager, 'owner');

		const { uuids } = await pushPositionsUseCase.execute(owner, { positions: [node] });

		uuid = uuids[node.clientRef] ?? '';
	});

	it('answers not found for a position that does not exist', async () => {
		await expectNotFound(user, 'missing');
	});

	it('answers a stranger the same as if it did not exist', async () => {
		await expectNotFound(user, uuid);
	});

	it('answers not found to somebody blocked, though everyone can see it', async () => {
		await setProfile(entityManager, owner, { positionVisibility: 'everyone' });
		await block(entityManager, user, owner);

		await expectNotFound(user, uuid);
	});

	it('does not look at who can see the games', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'everyone' });

		await expectNotFound(user, uuid);
	});

	it('puts the exception of the position before the profile', async () => {
		await setProfile(entityManager, owner, { positionVisibility: 'nobody' });
		await entityManager.fork().nativeUpdate(Position, { uuid }, { visibility: 'everyone' });

		expect((await useCase.execute(user, uuid)).uuid).toBe(uuid);
	});

	it('answers not found through a link that does not lead to it', async () => {
		const { secondPosition } = await seedLineage(entityManager, owner);

		await expectNotFound(user, uuid, secondPosition);
	});

	it('shows a stranger the position through a link that leads to it, without names', async () => {
		const { firstPosition, secondPosition } = await seedLineage(entityManager, owner);

		expect(await useCase.execute(user, firstPosition, secondPosition)).toMatchObject({
			uuid: firstPosition,
			fen: AFTER_E4_E5,
			owner: { kind: 'anonymous' },
		});
	});

	it('shows the position to a friend, by default, with its owner', async () => {
		await relate(entityManager, user, owner);

		expect(await useCase.execute(user, uuid)).toStrictEqual({
			uuid,
			createdAt: node.createdAt,
			fen: node.fen,
			title: 'Italiana',
			owner: { kind: 'user', user: { uuid: owner.uuid, username: 'owner', avatar: null } },
		});
	});

	it('shows the position to its owner, though nobody else can see it', async () => {
		await setProfile(entityManager, owner, { positionVisibility: 'nobody' });

		expect((await useCase.execute(owner, uuid)).uuid).toBe(uuid);
	});
});
