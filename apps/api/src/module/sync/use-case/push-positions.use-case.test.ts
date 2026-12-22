import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { seedLineage } from '../../lineage/test/lineage.fixture';
import { Position } from '../../position/position.entity';
import { relate } from '../../privacy/test/relation.fixture';
import { User } from '../../user/user.entity';
import { SyncModule } from '../sync.module';
import { AFTER_E4, AFTER_E4_C5, gameNode, positionNode } from '../test/game.fixture';
import { CLOSED, LATER, resetTrainingFixtures, seedUser } from '../test/training-tree.fixture';

import { PushGamesUseCase } from './push-games.use-case';
import { PushPositionsUseCase } from './push-positions.use-case';

const FUTURE = '2099-01-01T00:00:00.000Z';

const LATER_STAMP = LATER.toISOString();

describe('PushPositionsUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: PushPositionsUseCase;
	let pushGamesUseCase: PushGamesUseCase;
	let user: User;

	async function storedPositions(): Promise<Position[]> {
		return entityManager.fork().find(Position, {}, { orderBy: { createdAt: 'asc' } });
	}

	async function pushedGame(owner: User): Promise<string> {
		const node = gameNode();
		const { uuids } = await pushGamesUseCase.execute(owner, { games: [node] });

		return uuids[node.clientRef] ?? '';
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(PushPositionsUseCase);
		pushGamesUseCase = module.get(PushGamesUseCase);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
	});

	describe('the request', () => {
		it('refuses a request that lists the same position twice', async () => {
			const node = positionNode();

			await expect(useCase.execute(user, { positions: [node, node] })).rejects.toThrow(
				BadRequestException,
			);
			expect(await storedPositions()).toHaveLength(0);
		});
	});

	describe('a position that cannot be read', () => {
		it('is refused for what breaks its shape while the rest of the request goes up', async () => {
			const broken = { ...positionNode(), title: '', visibility: 'public' };
			const fine = positionNode();

			const result = await useCase.execute(user, { positions: [broken, fine] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: broken.clientRef, reason: expect.stringMatching(/^title .+, visibility /u) },
			]);
			expect(Object.keys(result.uuids)).toStrictEqual([fine.clientRef]);
			expect(await storedPositions()).toHaveLength(1);
		});
	});

	describe('a position that is already there', () => {
		it('refuses a position of somebody else while the rest of the request goes up', async () => {
			const node = positionNode();
			const fine = positionNode();
			const other = await seedUser(entityManager, 'other');

			await useCase.execute(other, { positions: [node] });

			const result = await useCase.execute(user, { positions: [node, fine] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'not a position of yours' },
			]);
			expect(Object.keys(result.uuids)).toStrictEqual([fine.clientRef]);
		});

		it('refuses a newer visibility dated in the future, and keeps the one it has', async () => {
			const node = positionNode();

			await useCase.execute(user, { positions: [node] });

			const result = await useCase.execute(user, {
				positions: [{ ...node, visibility: 'everyone', updatedAt: FUTURE }],
			});

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'updatedAt cannot be in the future' },
			]);
			expect((await storedPositions())[0]?.visibility ?? null).toBeNull();
		});

		it('takes a newer visibility and moves the server mark', async () => {
			const node = positionNode();
			const first = await useCase.execute(user, { positions: [node] });

			const second = await useCase.execute(user, {
				positions: [{ ...node, visibility: 'nobody', updatedAt: LATER_STAMP }],
			});

			const [position] = await storedPositions();

			expect(second.uuids).toStrictEqual(first.uuids);
			expect(position?.visibility).toBe('nobody');
			expect(position?.updatedAt).toStrictEqual(LATER);
			expect(position?.receivedAt.toISOString()).toBe(second.receivedAt);
		});

		it('keeps the visibility it has against an older one', async () => {
			const node = positionNode();

			await useCase.execute(user, {
				positions: [{ ...node, visibility: 'friends', updatedAt: LATER_STAMP }],
			});
			await useCase.execute(user, { positions: [{ ...node, visibility: 'everyone' }] });

			expect((await storedPositions())[0]?.visibility).toBe('friends');
		});

		it('changes nothing else, whatever comes with the newer visibility', async () => {
			const node = positionNode();

			await useCase.execute(user, { positions: [node] });

			await useCase.execute(user, {
				positions: [
					{ ...node, fen: AFTER_E4, title: 'Otra', visibility: 'everyone', updatedAt: LATER_STAMP },
				],
			});

			const [position] = await storedPositions();

			expect(position?.visibility).toBe('everyone');
			expect(position?.fen).toBe(node.fen);
			expect(position?.title ?? null).toBeNull();
		});

		it('finds a position by the uuid it was given once it went up', async () => {
			const node = positionNode();
			const { uuids } = await useCase.execute(user, { positions: [node] });

			await useCase.execute(user, {
				positions: [
					{ ...node, uuid: uuids[node.clientRef], visibility: 'everyone', updatedAt: LATER_STAMP },
				],
			});

			expect(await storedPositions()).toHaveLength(1);
			expect((await storedPositions())[0]?.visibility).toBe('everyone');
		});
	});

	describe('a new position', () => {
		it('is refused when its fen is not a position, while the rest goes up', async () => {
			const broken = positionNode({ fen: '8/8/8/8/8/8/8/8 w - - 0 1' });
			const fine = positionNode();

			const result = await useCase.execute(user, { positions: [broken, fine] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: broken.clientRef, reason: 'fen is not a valid position' },
			]);
			expect(Object.keys(result.uuids)).toStrictEqual([fine.clientRef]);
			expect(await storedPositions()).toHaveLength(1);
		});

		it('is refused when its game belongs to somebody else who does not include them', async () => {
			const other = await seedUser(entityManager, 'other');
			const node = positionNode({ sourceGameUuid: await pushedGame(other), sourceAt: 2 });

			const result = await useCase.execute(user, { positions: [node] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'sourceGameUuid is not a game you can see' },
			]);
		});

		it('is refused when the link it came through does not lead to its game', async () => {
			const other = await seedUser(entityManager, 'other');
			const { secondPosition } = await seedLineage(entityManager, other);
			const node = positionNode({
				sourceGameUuid: await pushedGame(other),
				sourceVia: secondPosition,
				sourceAt: 2,
			});

			const result = await useCase.execute(user, { positions: [node] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'sourceGameUuid is not a game you can see' },
			]);
		});

		it('is refused when its game does not reach it after that many steps', async () => {
			const node = positionNode({ sourceGameUuid: await pushedGame(user), sourceAt: 1 });

			const result = await useCase.execute(user, { positions: [node] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'fen is not where the source leads' },
			]);
		});

		it('is refused when it claims to be born in the future', async () => {
			const node = positionNode({ createdAt: FUTURE, updatedAt: FUTURE });

			const result = await useCase.execute(user, { positions: [node] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'createdAt cannot be in the future' },
			]);
			expect(await storedPositions()).toHaveLength(0);
		});

		it('goes up on its own, with a uuid of the server', async () => {
			const node = positionNode({ title: 'Italiana', visibility: 'friends' });

			const result = await useCase.execute(user, { positions: [node] });

			const [position] = await storedPositions();

			expect(result.uuids).toStrictEqual({ [node.clientRef]: position?.uuid });
			expect(position?.uuid).not.toBe(node.clientRef);
			expect(position?.clientRef).toBe(node.clientRef);
			expect(position?.owner.uuid).toBe(user.uuid);
			expect(position?.title).toBe('Italiana');
			expect(position?.visibility).toBe('friends');
			expect(position?.sourceGame ?? null).toBeNull();
			expect(position?.updatedAt).toStrictEqual(CLOSED);
			expect(position?.receivedAt.toISOString()).toBe(result.receivedAt);
		});

		it('goes up linked to the game and the step it was saved at', async () => {
			const game = await pushedGame(user);
			const node = positionNode({ sourceGameUuid: game, sourceAt: 2 });

			await useCase.execute(user, { positions: [node] });

			const [position] = await storedPositions();

			expect(position?.sourceGame?.uuid).toBe(game);
			expect(position?.sourceAt).toBe(2);
			expect(position?.sourceMoves ?? null).toBeNull();
		});

		it('goes up linked to the game of a friend', async () => {
			const other = await seedUser(entityManager, 'other');
			const game = await pushedGame(other);

			await relate(entityManager, user, other);

			const result = await useCase.execute(user, {
				positions: [positionNode({ sourceGameUuid: game, sourceAt: 2 })],
			});

			expect(result.rejected).toStrictEqual([]);
			expect((await storedPositions())[0]?.sourceGame?.uuid).toBe(game);
		});

		it('goes up linked to a game reached through a link', async () => {
			const other = await seedUser(entityManager, 'other');
			const { firstGame, secondPosition } = await seedLineage(entityManager, other);
			const node = positionNode({
				sourceGameUuid: firstGame,
				sourceVia: secondPosition,
				sourceAt: 2,
			});

			const result = await useCase.execute(user, { positions: [node] });
			const uuid = result.uuids[node.clientRef] ?? '';
			const position = await entityManager.fork().findOneOrFail(Position, { uuid });

			expect(result.rejected).toStrictEqual([]);
			expect(position.sourceGame?.uuid).toBe(firstGame);
		});

		it('goes up with the line explored from that step', async () => {
			const game = await pushedGame(user);
			const node = positionNode({
				fen: AFTER_E4_C5,
				sourceGameUuid: game,
				sourceAt: 1,
				sourceMoves: ['c7c5'],
			});

			await useCase.execute(user, { positions: [node] });

			const [position] = await storedPositions();

			expect(position?.sourceAt).toBe(1);
			expect(position?.sourceMoves).toStrictEqual(['c7c5']);
		});
	});
});
