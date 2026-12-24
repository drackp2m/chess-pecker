import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { FriendshipStatus } from '../../friendship/definition/friendship-status.enum';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';
import { block, relate } from '../test/relation.fixture';

import { loadViewer } from './load-viewer.util';

describe('loadViewer', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let user: User;
	let other: User;

	async function includes(visibility: 'friends' | 'everyone'): Promise<boolean> {
		const person = { user: other, visibility };
		const viewer = await loadViewer(entityManager.fork(), user, [person]);

		return viewer.isIncludedBy(person);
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
		other = await seedUser(entityManager, 'other');
	});

	it('knows the viewer without anybody else around', async () => {
		const viewer = await loadViewer(entityManager.fork(), user, []);

		expect(viewer.is(user)).toBe(true);
	});

	it.each([
		FriendshipStatus.Pending,
		FriendshipStatus.Declined,
		FriendshipStatus.Cancelled,
		FriendshipStatus.Ended,
	])('does not take a %s request for a friendship', async (status) => {
		await relate(entityManager, user, other, status);

		expect(await includes('friends')).toBe(false);
	});

	it('does not take the friend of somebody else for a friend', async () => {
		await relate(entityManager, other, await seedUser(entityManager, 'third'));

		expect(await includes('friends')).toBe(false);
	});

	it('finds a friend whoever asked', async () => {
		const third = await seedUser(entityManager, 'third');

		await relate(entityManager, user, other);
		await relate(entityManager, third, user);

		const people = [other, third].map((person) => ({
			user: person,
			visibility: 'friends' as const,
		}));
		const viewer = await loadViewer(entityManager.fork(), user, people);

		expect(people.map((person) => viewer.isIncludedBy(person))).toStrictEqual([true, true]);
	});

	it('finds a block whoever set it', async () => {
		const third = await seedUser(entityManager, 'third');

		await block(entityManager, user, other);
		await block(entityManager, third, user);

		const people = [other, third].map((person) => ({
			user: person,
			visibility: 'everyone' as const,
		}));
		const viewer = await loadViewer(entityManager.fork(), user, people);

		expect(people.map((person) => viewer.isIncludedBy(person))).toStrictEqual([false, false]);
	});
});
