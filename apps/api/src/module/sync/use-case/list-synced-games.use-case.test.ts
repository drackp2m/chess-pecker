import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { Game } from '../../game/game.entity';
import { User } from '../../user/user.entity';
import { SyncModule } from '../sync.module';
import { START_FEN, gameNode, importedNode } from '../test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../test/training-tree.fixture';

import { GetSyncSummaryUseCase } from './get-sync-summary.use-case';
import { GetSyncedGameUseCase } from './get-synced-game.use-case';
import { ListSyncedGamesUseCase } from './list-synced-games.use-case';
import { PushGamesUseCase } from './push-games.use-case';

describe('ListSyncedGamesUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ListSyncedGamesUseCase;
	let getUseCase: GetSyncedGameUseCase;
	let summaryUseCase: GetSyncSummaryUseCase;
	let pushUseCase: PushGamesUseCase;
	let user: User;

	async function seedFriendGame(owner: User): Promise<void> {
		const em = entityManager.fork();

		em.persist(
			new Game({
				owner,
				kind: 'friend',
				white: owner,
				startFen: START_FEN,
				moves: [],
				status: 'playing',
			}),
		);

		await em.flush();
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ListSyncedGamesUseCase);
		getUseCase = module.get(GetSyncedGameUseCase);
		summaryUseCase = module.get(GetSyncSummaryUseCase);
		pushUseCase = module.get(PushGamesUseCase);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
	});

	it('leaves out what belongs to somebody else and the games played with friends', async () => {
		const other = await seedUser(entityManager, 'other');

		await pushUseCase.execute(other, { games: [gameNode()] });
		await seedFriendGame(user);

		expect(await useCase.execute(user, {})).toStrictEqual([]);
	});

	it('answers each game as the device wrote it, with the colour of its owner', async () => {
		const node = gameNode({ playerColor: 'black', explorations: [{ at: 1, events: ['c7c5'] }] });
		const result = await pushUseCase.execute(user, { games: [node] });

		const [game] = await useCase.execute(user, {});

		expect(game).toStrictEqual({
			uuid: result.uuids[node.clientRef],
			clientRef: node.clientRef,
			createdAt: node.createdAt,
			updatedAt: node.updatedAt,
			receivedAt: result.receivedAt,
			kind: 'engine',
			playerColor: 'black',
			startFen: node.startFen,
			record: node.record,
			explorations: node.explorations,
			moves: node.moves,
			status: 'playing',
			result: null,
			termination: null,
			opponentModel: 'stockfish',
			stockfishElo: 1500,
		});
	});

	it('walks a push that does not fit in one page without losing a game', async () => {
		const nodes = [importedNode(), importedNode(), importedNode()];
		const { receivedAt } = await pushUseCase.execute(user, { games: nodes });

		const first = await useCase.execute(user, { limit: 2 });
		const last = first.at(-1);
		const second = await useCase.execute(user, {
			since: new Date(receivedAt),
			...(undefined === last ? {} : { after: last.uuid }),
			limit: 2,
		});

		expect(first).toHaveLength(2);
		expect(second).toHaveLength(1);
		expect(new Set([...first, ...second].map((game) => game.clientRef))).toStrictEqual(
			new Set(nodes.map((node) => node.clientRef)),
		);
	});

	it('reads the stamp it is given again when no uuid comes with it', async () => {
		const { receivedAt } = await pushUseCase.execute(user, { games: [gameNode()] });

		expect(await useCase.execute(user, { since: new Date(receivedAt) })).toHaveLength(1);
	});

	it('counts the games in the summary, without those played with friends', async () => {
		const { receivedAt } = await pushUseCase.execute(user, {
			games: [gameNode(), importedNode()],
		});

		await seedFriendGame(user);

		expect((await summaryUseCase.execute(user)).games).toStrictEqual({
			cursor: receivedAt,
			count: 2,
		});
	});

	describe('one game', () => {
		it('is not found when it belongs to somebody else', async () => {
			const other = await seedUser(entityManager, 'other');
			const node = gameNode();
			const { uuids } = await pushUseCase.execute(other, { games: [node] });

			await expect(getUseCase.execute(user, uuids[node.clientRef] ?? '')).rejects.toThrow(
				NotFoundException,
			);
		});

		it('is answered as the list answers it', async () => {
			const node = gameNode();
			const { uuids } = await pushUseCase.execute(user, { games: [node] });

			expect(await getUseCase.execute(user, uuids[node.clientRef] ?? '')).toStrictEqual(
				(await useCase.execute(user, {}))[0],
			);
		});
	});
});
