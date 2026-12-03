import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { User } from '../../user/user.entity';
import { SyncModule } from '../sync.module';
import { gameNode, positionNode } from '../test/game.fixture';
import { resetTrainingFixtures, seedUser } from '../test/training-tree.fixture';

import { GetSyncSummaryUseCase } from './get-sync-summary.use-case';
import { ListSyncedPositionsUseCase } from './list-synced-positions.use-case';
import { PushGamesUseCase } from './push-games.use-case';
import { PushPositionsUseCase } from './push-positions.use-case';

describe('ListSyncedPositionsUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: ListSyncedPositionsUseCase;
	let summaryUseCase: GetSyncSummaryUseCase;
	let pushUseCase: PushPositionsUseCase;
	let pushGamesUseCase: PushGamesUseCase;
	let user: User;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(ListSyncedPositionsUseCase);
		summaryUseCase = module.get(GetSyncSummaryUseCase);
		pushUseCase = module.get(PushPositionsUseCase);
		pushGamesUseCase = module.get(PushGamesUseCase);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
	});

	it('leaves out what belongs to somebody else', async () => {
		const other = await seedUser(entityManager, 'other');

		await pushUseCase.execute(other, { positions: [positionNode()] });

		expect(await useCase.execute(user, {})).toStrictEqual([]);
	});

	it('answers each position as the device wrote it, with the game it came from', async () => {
		const game = gameNode();
		const { uuids: games } = await pushGamesUseCase.execute(user, { games: [game] });
		const node = positionNode({
			title: 'Italiana',
			sourceGameUuid: games[game.clientRef],
			sourcePly: 2,
			visibility: 'everyone',
		});
		const result = await pushUseCase.execute(user, { positions: [node] });

		const [position] = await useCase.execute(user, {});

		expect(position).toStrictEqual({
			uuid: result.uuids[node.clientRef],
			clientRef: node.clientRef,
			createdAt: node.createdAt?.toISOString(),
			updatedAt: node.updatedAt?.toISOString(),
			receivedAt: result.receivedAt,
			fen: node.fen,
			title: 'Italiana',
			sourceGameUuid: games[game.clientRef],
			sourcePly: 2,
			visibility: 'everyone',
		});
	});

	it('answers a position with no game and the visibility of the profile', async () => {
		const node = positionNode();
		const result = await pushUseCase.execute(user, { positions: [node] });

		expect(await useCase.execute(user, {})).toStrictEqual([
			{
				uuid: result.uuids[node.clientRef],
				clientRef: node.clientRef,
				createdAt: node.createdAt?.toISOString(),
				updatedAt: node.updatedAt?.toISOString(),
				receivedAt: result.receivedAt,
				fen: node.fen,
				visibility: null,
			},
		]);
	});

	it('walks a push that does not fit in one page without losing a position', async () => {
		const nodes = [positionNode(), positionNode(), positionNode()];
		const { receivedAt } = await pushUseCase.execute(user, { positions: nodes });

		const first = await useCase.execute(user, { limit: 2 });
		const last = first.at(-1);
		const second = await useCase.execute(user, {
			since: new Date(receivedAt),
			...(undefined === last ? {} : { after: last.uuid }),
			limit: 2,
		});

		expect(first).toHaveLength(2);
		expect(second).toHaveLength(1);
		expect(new Set([...first, ...second].map((position) => position.clientRef))).toStrictEqual(
			new Set(nodes.map((node) => node.clientRef)),
		);
	});

	it('counts the positions in the summary', async () => {
		const { receivedAt } = await pushUseCase.execute(user, {
			positions: [positionNode(), positionNode()],
		});

		expect((await summaryUseCase.execute(user)).positions).toStrictEqual({
			cursor: receivedAt,
			count: 2,
		});
	});
});
