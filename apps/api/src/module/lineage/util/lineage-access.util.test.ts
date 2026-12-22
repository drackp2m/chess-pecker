import type { LineageEntity } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { block } from '../../privacy/test/relation.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';
import { SeededLineage, seedLineage } from '../test/lineage.fixture';

import { isReachedThrough } from './lineage-access.util';

describe('isReachedThrough', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let user: User;
	let owner: User;
	let lineage: SeededLineage;

	async function isReached(
		via: string | undefined,
		entity: LineageEntity,
		uuid: string,
	): Promise<boolean> {
		return isReachedThrough(entityManager.fork(), user, via, { entity, uuid });
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		owner = await seedUser(entityManager, 'owner');
		lineage = await seedLineage(entityManager, owner);
	});

	it('reaches nothing without a link to come from', async () => {
		expect(await isReached(undefined, 'game', lineage.firstGame)).toBe(false);
	});

	it('reaches nothing from a link that does not exist', async () => {
		expect(await isReached('missing', 'game', lineage.firstGame)).toBe(false);
	});

	it('does not reach what is not on the path of the link', async () => {
		const other = await seedLineage(entityManager, owner);

		expect(await isReached(lineage.secondPosition, 'game', other.firstGame)).toBe(false);
	});

	it('does not reach what came after the link', async () => {
		expect(await isReached(lineage.firstPosition, 'game', lineage.secondGame)).toBe(false);
	});

	it('does not reach anything from a link the viewer cannot see directly', async () => {
		expect(await isReached(lineage.secondGame, 'game', lineage.firstGame)).toBe(false);
	});

	it('does not reach anything from a link whose owner blocked the viewer', async () => {
		await block(entityManager, owner, user);

		expect(await isReached(lineage.secondPosition, 'game', lineage.firstGame)).toBe(false);
	});

	it('reaches every link on the path of one the viewer can see', async () => {
		const { secondPosition, secondGame, firstPosition, firstGame } = lineage;

		expect(await isReached(secondPosition, 'game', secondGame)).toBe(true);
		expect(await isReached(secondPosition, 'position', firstPosition)).toBe(true);
		expect(await isReached(secondPosition, 'game', firstGame)).toBe(true);
	});
});
