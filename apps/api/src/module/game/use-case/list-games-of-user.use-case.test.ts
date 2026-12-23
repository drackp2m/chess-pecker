import type { ListOfUserRequestParsed } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import type { EntityData } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { block, relate, setProfile } from '../../privacy/test/relation.fixture';
import { START_FEN } from '../../sync/test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';
import { Game } from '../game.entity';

import { ListGamesOfUserUseCase } from './list-games-of-user.use-case';

function sorted(uuids: string[]): string[] {
	return uuids.toSorted((first, second) => first.localeCompare(second));
}

describe('ListGamesOfUserUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ListGamesOfUserUseCase;
	let user: User;
	let owner: User;
	let rival: User;

	async function seedGame(over: EntityData<Game> = {}): Promise<string> {
		const game = new Game({
			owner,
			kind: 'engine',
			white: owner,
			status: 'playing',
			startFen: START_FEN,
			record: ['e2e4', 'e7e5'],
			...over,
		});

		await entityManager.fork().persist(game).flush();

		return game.uuid;
	}

	async function listed(
		viewer: User,
		page: Partial<ListOfUserRequestParsed> = {},
	): Promise<string[]> {
		const { items } = await useCase.execute(viewer, { username: 'owner', ...page });

		return items.map((game) => game.uuid);
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ListGamesOfUserUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		owner = await seedUser(entityManager, 'owner');
		rival = await seedUser(entityManager, 'rival');
	});

	it('answers not found for an account that does not exist', async () => {
		const listing = useCase.execute(user, { username: 'missing' });

		await expect(listing).rejects.toThrow(NotFoundException);
		await expect(listing).rejects.toMatchObject({ response: { user: 'not exists' } });
	});

	it('lists nothing to somebody blocked, though everyone can see the games', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'everyone' });
		await relate(entityManager, owner, user);
		await block(entityManager, owner, user);
		await seedGame({ whiteVisibility: 'everyone' });

		expect(await useCase.execute(user, { username: 'owner' })).toStrictEqual({
			items: [],
			hasMore: false,
		});
	});

	it('lists to a stranger only the games left to everyone, in either color', async () => {
		await seedGame();
		await seedGame({ whiteVisibility: 'friends' });
		await seedGame({ kind: 'imported', white: null });

		const white = await seedGame({ whiteVisibility: 'everyone' });
		const black = await seedGame({ white: null, black: owner, blackVisibility: 'everyone' });

		expect(sorted(await listed(user))).toStrictEqual(sorted([white, black]));
	});

	it('leaves out the exceptions that do not reach the viewer, whatever the profile says', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'everyone' });
		await seedGame({ whiteVisibility: 'nobody' });
		await seedGame({ whiteVisibility: 'friends' });

		const inherited = await seedGame();

		expect(await listed(user)).toStrictEqual([inherited]);
	});

	it('leaves out a game that only the other player shows, so it does not give the owner away', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'nobody' });
		await setProfile(entityManager, rival, { gameVisibility: 'everyone' });
		await seedGame({ kind: 'friend', black: rival, blackVisibility: 'everyone' });

		expect(await listed(user)).toStrictEqual([]);
	});

	it('leaves out the games of other people', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'everyone' });
		await setProfile(entityManager, rival, { gameVisibility: 'everyone' });
		await seedGame({ owner: rival, white: rival });

		expect(await listed(user)).toStrictEqual([]);
	});

	it('pages from the newest, telling apart the games born at once', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'everyone' });

		const old = await seedGame({ createdAt: new Date('2026-12-01T09:00:00.000Z') });
		const at = new Date('2026-12-02T09:00:00.000Z');
		const twins = [await seedGame({ createdAt: at }), await seedGame({ createdAt: at })];
		const first = await useCase.execute(user, { username: 'owner', limit: 1 });
		const second = await useCase.execute(user, {
			username: 'owner',
			limit: 1,
			before: at,
			beforeUuid: first.items[0]?.uuid,
		});
		const third = await useCase.execute(user, {
			username: 'owner',
			limit: 1,
			before: at,
			beforeUuid: second.items[0]?.uuid,
		});

		expect([first, second].map(({ items }) => items[0]?.uuid)).toStrictEqual(
			sorted(twins).toReversed(),
		);
		expect([first.hasMore, second.hasMore, third.hasMore]).toStrictEqual([true, true, false]);
		expect(third.items.map((game) => game.uuid)).toStrictEqual([old]);
	});

	it('lists to a friend what the profile leaves to friends, the imported ones too', async () => {
		await relate(entityManager, user, owner);

		const played = await seedGame();
		const imported = await seedGame({ kind: 'imported', white: null });

		expect(sorted(await listed(user))).toStrictEqual(sorted([played, imported]));
	});

	it('names the owner and leaves anonymous a rival who does not include the viewer', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'everyone' });

		const uuid = await seedGame({ kind: 'friend', black: rival });
		const { items } = await useCase.execute(user, { username: 'owner' });

		expect(items).toMatchObject([
			{
				uuid,
				white: { kind: 'user', user: { uuid: owner.uuid, username: 'owner' } },
				black: { kind: 'anonymous' },
			},
		]);
		expect(JSON.stringify(items)).not.toContain(rival.uuid);
	});

	it('lists everything to the owner, though nobody else can see it', async () => {
		await setProfile(entityManager, owner, { gameVisibility: 'nobody' });

		const uuids = [await seedGame(), await seedGame({ whiteVisibility: 'nobody' })];

		expect(sorted(await listed(owner))).toStrictEqual(sorted(uuids));
	});
});
