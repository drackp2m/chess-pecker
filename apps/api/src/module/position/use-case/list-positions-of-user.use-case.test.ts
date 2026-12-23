import { EntityManager } from '@mikro-orm/core';
import type { EntityData } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { block, relate, setProfile } from '../../privacy/test/relation.fixture';
import { AFTER_E4_E5 } from '../../sync/test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';
import { Position } from '../position.entity';

import { ListPositionsOfUserUseCase } from './list-positions-of-user.use-case';

function sorted(uuids: string[]): string[] {
	return uuids.toSorted((first, second) => first.localeCompare(second));
}

describe('ListPositionsOfUserUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ListPositionsOfUserUseCase;
	let user: User;
	let owner: User;

	async function seedPosition(over: EntityData<Position> = {}): Promise<string> {
		const position = new Position({ owner, fen: AFTER_E4_E5, ...over });

		await entityManager.fork().persist(position).flush();

		return position.uuid;
	}

	async function listed(viewer: User): Promise<string[]> {
		const { items } = await useCase.execute(viewer, { username: 'owner' });

		return items.map((position) => position.uuid);
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ListPositionsOfUserUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		owner = await seedUser(entityManager, 'owner');
	});

	it('answers not found for an account that does not exist', async () => {
		const listing = useCase.execute(user, { username: 'missing' });

		await expect(listing).rejects.toThrow(NotFoundException);
		await expect(listing).rejects.toMatchObject({ response: { user: 'not exists' } });
	});

	it('lists nothing to somebody who blocked the owner, though everyone can see them', async () => {
		await setProfile(entityManager, owner, { positionVisibility: 'everyone' });
		await block(entityManager, user, owner);
		await seedPosition({ visibility: 'everyone' });

		expect(await useCase.execute(user, { username: 'owner' })).toStrictEqual({
			items: [],
			hasMore: false,
		});
	});

	it('lists to a stranger only the positions left to everyone, not looking at the games', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'everyone' });
		await seedPosition();
		await seedPosition({ visibility: 'friends' });

		const shown = await seedPosition({ visibility: 'everyone' });

		expect(await listed(user)).toStrictEqual([shown]);
	});

	it('leaves out the exceptions that do not reach the viewer, whatever the profile says', async () => {
		await setProfile(entityManager, owner, { positionVisibility: 'everyone' });
		await seedPosition({ visibility: 'nobody' });

		const inherited = await seedPosition();

		expect(await listed(user)).toStrictEqual([inherited]);
	});

	it('leaves out the positions of other people', async () => {
		await seedPosition({ owner: user, visibility: 'everyone' });

		expect(await listed(user)).toStrictEqual([]);
	});

	it('pages from the newest', async () => {
		await relate(entityManager, owner, user);

		const at = new Date('2026-12-02T09:00:00.000Z');
		const old = await seedPosition({ createdAt: new Date('2026-12-01T09:00:00.000Z') });
		const recent = await seedPosition({ createdAt: at });
		const first = await useCase.execute(user, { username: 'owner', limit: 1 });
		const second = await useCase.execute(user, {
			username: 'owner',
			limit: 1,
			before: at,
			beforeUuid: recent,
		});

		expect(first).toMatchObject({ items: [{ uuid: recent }], hasMore: true });
		expect(second).toMatchObject({ items: [{ uuid: old }], hasMore: false });
	});

	it('lists to a friend what the profile leaves to friends, with its owner', async () => {
		await relate(entityManager, owner, user);

		const uuid = await seedPosition({ title: 'Italiana' });
		const { items } = await useCase.execute(user, { username: 'owner' });

		expect(items).toMatchObject([
			{ uuid, title: 'Italiana', owner: { kind: 'user', user: { username: 'owner' } } },
		]);
	});

	it('lists everything to the owner, though nobody else can see it', async () => {
		await setProfile(entityManager, owner, { positionVisibility: 'nobody' });

		const uuids = [await seedPosition(), await seedPosition({ visibility: 'nobody' })];

		expect(sorted(await listed(owner))).toStrictEqual(sorted(uuids));
	});
});
