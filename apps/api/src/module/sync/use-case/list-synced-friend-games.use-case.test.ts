import type { EntityData } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { Game } from '../../game/game.entity';
import { Position } from '../../position/position.entity';
import { User } from '../../user/user.entity';
import { SyncModule } from '../sync.module';
import { START_FEN } from '../test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../test/training-tree.fixture';

import { GetSyncSummaryUseCase } from './get-sync-summary.use-case';
import { ListSyncedFriendGamesUseCase } from './list-synced-friend-games.use-case';

const RECEIVED = new Date('2026-12-24T10:00:00.000Z');

const LATER = new Date('2026-12-24T11:00:00.000Z');

describe('ListSyncedFriendGamesUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ListSyncedFriendGamesUseCase;
	let summaryUseCase: GetSyncSummaryUseCase;
	let ada: User;
	let bob: User;

	async function seedFriendGame(over: EntityData<Game> = {}, receivedAt = RECEIVED): Promise<Game> {
		const game = new Game({
			kind: 'friend',
			owner: ada,
			white: ada,
			black: bob,
			startFen: START_FEN,
			timeControl: '600',
			record: ['e2e4'],
			elapsedMs: [2_000],
			status: 'over',
			result: '1-0',
			termination: 'resignation',
			...over,
		});

		game.receivedAt = receivedAt;

		await entityManager.fork().persist(game).flush();

		return game;
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ListSyncedFriendGamesUseCase);
		summaryUseCase = module.get(GetSyncSummaryUseCase);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		ada = await resetTrainingFixtures(entityManager);
		bob = await seedUser(entityManager, 'bob');
	});

	it('leaves out the ones being played and those of others', async () => {
		const carol = await seedUser(entityManager, 'carol');

		await seedFriendGame({ status: 'playing', result: null, termination: null });
		await seedFriendGame({ owner: carol, white: carol });

		expect(await useCase.execute(ada, {})).toStrictEqual([]);
		expect((await summaryUseCase.execute(ada)).friendGames).toStrictEqual({
			cursor: null,
			count: 0,
		});
	});

	it('answers both players with the whole game, whoever invited', async () => {
		const game = await seedFriendGame();
		const expected = {
			uuid: game.uuid,
			white: { uuid: ada.uuid, username: ada.username },
			black: { uuid: bob.uuid, username: bob.username },
			startFen: START_FEN,
			timeControl: '600',
			record: ['e2e4'],
			elapsedMs: [2_000],
			explorations: [],
			nowMs: 2_000,
			status: 'over',
			result: '1-0',
			termination: 'resignation',
			createdAt: game.createdAt.toISOString(),
			updatedAt: game.updatedAt.toISOString(),
			receivedAt: RECEIVED.toISOString(),
		};

		expect(await useCase.execute(ada, {})).toStrictEqual([expected]);
		expect(await useCase.execute(bob, {})).toStrictEqual([expected]);
	});

	it('answers each player only with what they explored', async () => {
		await seedFriendGame({
			explorations: [
				{ color: 'white', at: 1, events: ['c7c5'] },
				{ color: 'black', at: 1, events: ['e7e6'] },
			],
		});

		const [forAda] = await useCase.execute(ada, {});
		const [forBob] = await useCase.execute(bob, {});

		expect(forAda?.explorations).toStrictEqual([{ at: 1, events: ['c7c5'] }]);
		expect(forBob?.explorations).toStrictEqual([{ at: 1, events: ['e7e6'] }]);
	});

	it('names the saved position the game started from', async () => {
		const startPosition = new Position({ owner: ada, fen: START_FEN });

		await entityManager.fork().persist(startPosition).flush();
		await seedFriendGame({ startPosition });

		const [game] = await useCase.execute(bob, {});

		expect(game?.startPositionUuid).toBe(startPosition.uuid);
	});

	it('walks the games page by page, by when each one ended', async () => {
		const second = await seedFriendGame({}, LATER);
		const first = await seedFriendGame();
		const page = await useCase.execute(bob, { limit: 1 });
		const next = await useCase.execute(bob, { since: RECEIVED, after: first.uuid, limit: 1 });

		expect(page.map(({ uuid }) => uuid)).toEqual([first.uuid]);
		expect(next.map(({ uuid }) => uuid)).toEqual([second.uuid]);
	});

	it('says in the summary how many there are and when the last one ended', async () => {
		await seedFriendGame();
		await seedFriendGame({}, LATER);

		expect((await summaryUseCase.execute(bob)).friendGames).toStrictEqual({
			cursor: LATER.toISOString(),
			count: 2,
		});
	});
});
