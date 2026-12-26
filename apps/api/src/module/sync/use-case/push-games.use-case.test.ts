import { MAX_IMPORTED_GAMES, SYNC_CLASH_REASON } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { HttpStatus } from '@nestjs/common';
import { TestingModule } from '@nestjs/testing';

import { BadRequestException } from '../../../shared/exception/bad-request.exception';
import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { Game } from '../../game/game.entity';
import { relate, setProfile } from '../../privacy/test/relation.fixture';
import { User } from '../../user/user.entity';
import { GameSyncClashException } from '../definition/game-sync-clash.exception';
import { SyncModule } from '../sync.module';
import {
	AFTER_E4_E5,
	FOOLS_MATE,
	gameNode,
	importedNode,
	positionNode,
} from '../test/game.fixture';
import { LATER, resetTrainingFixtures, seedUser } from '../test/training-tree.fixture';

import { PushGamesUseCase } from './push-games.use-case';
import { PushPositionsUseCase } from './push-positions.use-case';

const FUTURE = '2099-01-01T00:00:00.000Z';

const LATER_STAMP = LATER.toISOString();

const GONE_POSITION = '0b5c1f0e-7a52-4c1e-9d43-6f2a8e1b7c90';

describe('PushGamesUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: PushGamesUseCase;
	let pushPositionsUseCase: PushPositionsUseCase;
	let user: User;

	async function storedGames(): Promise<Game[]> {
		return entityManager.fork().find(Game, {}, { orderBy: { createdAt: 'asc' } });
	}

	async function clashOf(push: Promise<unknown>): Promise<GameSyncClashException> {
		const error: unknown = await push.catch((caught: unknown) => caught);

		if (!(error instanceof GameSyncClashException)) {
			throw new Error(`expected a clash, got ${String(error)}`);
		}

		return error;
	}

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(PushGamesUseCase);
		pushPositionsUseCase = module.get(PushPositionsUseCase);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
	});

	describe('the request', () => {
		it('refuses a request that lists the same game twice', async () => {
			const node = gameNode();

			await expect(useCase.execute(user, { games: [node, node] })).rejects.toThrow(
				BadRequestException,
			);
			expect(await storedGames()).toHaveLength(0);
		});
	});

	describe('a game that cannot be stored', () => {
		it('is refused for what breaks its shape while the rest of the request goes up', async () => {
			const broken = { ...gameNode(), kind: 'friend', record: ['e2e4', 'e7'] };
			const fine = gameNode();

			const result = await useCase.execute(user, { games: [broken, fine] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: broken.clientRef, reason: expect.stringMatching(/^kind .+, record\.1 /u) },
			]);
			expect(Object.keys(result.uuids)).toStrictEqual([fine.clientRef]);
			expect(await storedGames()).toHaveLength(1);
		});

		it('is refused with its reason while the rest of the request goes up', async () => {
			const broken = gameNode({ record: ['e2e4', 'e2e4'] });
			const fine = gameNode();

			const result = await useCase.execute(user, { games: [broken, fine] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: broken.clientRef, reason: 'illegal-move at 1' },
			]);
			expect(Object.keys(result.uuids)).toStrictEqual([fine.clientRef]);
			expect(await storedGames()).toHaveLength(1);
		});
	});

	describe('a game that is already there', () => {
		it('refuses a game of somebody else while the rest of the request goes up', async () => {
			const node = gameNode();
			const fine = gameNode();
			const other = await seedUser(entityManager, 'other');

			await useCase.execute(other, { games: [node] });

			const result = await useCase.execute(user, { games: [node, fine] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'not a game of yours' },
			]);
			expect(Object.keys(result.uuids)).toStrictEqual([fine.clientRef]);
		});

		it('clashes when the record went another way, and keeps nothing of the request', async () => {
			const node = gameNode();
			const { uuids } = await useCase.execute(user, { games: [node] });
			const fresh = gameNode();

			const clash = await clashOf(
				useCase.execute(user, {
					games: [fresh, { ...node, record: ['e2e4', 'c7c5'] }],
				}),
			);

			expect(clash.getStatus()).toBe(HttpStatus.CONFLICT);
			expect(clash.getResponse()).toStrictEqual({
				message: SYNC_CLASH_REASON,
				statusCode: HttpStatus.CONFLICT,
				clash: { entity: 'game', clientRef: node.clientRef, uuid: uuids[node.clientRef] },
			});
			expect((await storedGames()).map((game) => game.clientRef)).toStrictEqual([node.clientRef]);
		});

		it('clashes when moves arrive for a game that was resigned elsewhere', async () => {
			const node = gameNode();

			await useCase.execute(user, {
				games: [{ ...node, status: 'over', result: '0-1', termination: 'resignation' }],
			});

			const longer = ['e2e4', 'e7e5', 'g1f3'];

			await expect(useCase.execute(user, { games: [{ ...node, record: longer }] })).rejects.toThrow(
				GameSyncClashException,
			);
		});

		it('refuses a longer record dated in the future, and leaves the game as it was', async () => {
			const node = gameNode();

			await useCase.execute(user, { games: [node] });

			const longer = ['e2e4', 'e7e5', 'g1f3'];
			const result = await useCase.execute(user, {
				games: [{ ...node, record: longer, updatedAt: FUTURE }],
			});

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'updatedAt cannot be in the future' },
			]);
			expect((await storedGames())[0]?.record).toStrictEqual(['e2e4', 'e7e5']);
		});

		it('takes a longer record, take-backs included, and moves the server mark', async () => {
			const node = gameNode();
			const first = await useCase.execute(user, { games: [node] });
			const record = ['e2e4', 'e7e5', 'g1f3', -1, 'f1c4'];

			const second = await useCase.execute(user, {
				games: [{ ...node, record, updatedAt: LATER_STAMP }],
			});

			const [game] = await storedGames();

			expect(second.uuids).toStrictEqual(first.uuids);
			expect(game?.record).toStrictEqual(record);
			expect(game?.updatedAt).toStrictEqual(LATER);
			expect(game?.receivedAt.toISOString()).toBe(second.receivedAt);
		});

		it('takes a record that walks the line both ways, with its explorations', async () => {
			const node = gameNode();

			await useCase.execute(user, { games: [node] });

			const record = ['e2e4', 'e7e5', -2, 2, 'g1f3'];
			const explorations = [
				{ at: 3, events: ['c7c5'] },
				{ at: 4, events: ['d2d4', -1, 'c2c4'] },
			];
			const second = await useCase.execute(user, {
				games: [
					{
						...node,
						record,
						explorations,
						updatedAt: LATER_STAMP,
					},
				],
			});

			const [game] = await storedGames();

			expect(second.rejected).toStrictEqual([]);
			expect(game?.record).toStrictEqual(record);
			expect(game?.explorations).toStrictEqual(explorations);
		});

		it('clashes when an exploration went another way', async () => {
			const node = gameNode({ explorations: [{ at: 2, events: ['g1f3'] }] });

			await useCase.execute(user, { games: [node] });

			await expect(
				useCase.execute(user, {
					games: [{ ...node, explorations: [{ at: 2, events: ['d2d4'] }] }],
				}),
			).rejects.toThrow(GameSyncClashException);
		});

		it('keeps what it has when a shorter record arrives, and answers with its uuid', async () => {
			const node = gameNode();
			const longer = ['e2e4', 'e7e5', 'g1f3'];
			const first = await useCase.execute(user, {
				games: [{ ...node, record: longer }],
			});

			const second = await useCase.execute(user, { games: [node] });

			expect(second.uuids).toStrictEqual(first.uuids);
			expect((await storedGames())[0]?.record).toStrictEqual(longer);
		});

		it('finds a game by the uuid it was given once it went up', async () => {
			const node = gameNode();
			const { uuids } = await useCase.execute(user, { games: [node] });
			const longer = ['e2e4', 'e7e5', 'g1f3'];

			await useCase.execute(user, {
				games: [{ ...node, uuid: uuids[node.clientRef], record: longer }],
			});

			expect(await storedGames()).toHaveLength(1);
			expect((await storedGames())[0]?.record).toStrictEqual(longer);
		});
	});

	describe('an imported game already imported elsewhere', () => {
		it('clashes with the copy that went up first', async () => {
			const first = importedNode();
			const { uuids } = await useCase.execute(user, { games: [first] });
			const second = importedNode({ importKey: first.importKey });

			const clash = await clashOf(useCase.execute(user, { games: [second] }));

			expect(clash.clash).toStrictEqual({
				entity: 'game',
				clientRef: second.clientRef,
				uuid: uuids[first.clientRef],
			});
		});

		it('clashes with a copy earlier in the same request', async () => {
			const first = importedNode();
			const second = importedNode({ importKey: first.importKey });

			await expect(useCase.execute(user, { games: [first, second] })).rejects.toThrow(
				GameSyncClashException,
			);
			expect(await storedGames()).toHaveLength(0);
		});

		it('does not clash with the same key in somebody else’s account', async () => {
			const node = importedNode();
			const other = await seedUser(entityManager, 'other');

			await useCase.execute(other, { games: [node] });
			const result = await useCase.execute(user, {
				games: [importedNode({ importKey: node.importKey })],
			});

			expect(Object.keys(result.uuids)).toHaveLength(1);
		});
	});

	describe('an imported game in an account with no room for more', () => {
		function fillAccount(games: number): void {
			vi.spyOn(EntityManager.prototype, 'count').mockResolvedValueOnce(games);
		}

		afterEach(() => {
			vi.restoreAllMocks();
		});

		it('is refused past the limit while the ones that fit go up', async () => {
			const fits = importedNode();
			const spare = importedNode();
			const played = gameNode();

			fillAccount(MAX_IMPORTED_GAMES - 1);

			const result = await useCase.execute(user, { games: [fits, spare, played] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: spare.clientRef, reason: 'the account is full of imported games' },
			]);
			expect(Object.keys(result.uuids)).toStrictEqual([fits.clientRef, played.clientRef]);
		});

		it('is still confirmed when it had already gone up', async () => {
			const node = importedNode();
			const first = await useCase.execute(user, { games: [node] });

			fillAccount(MAX_IMPORTED_GAMES);

			const second = await useCase.execute(user, { games: [node] });

			expect(second.rejected).toStrictEqual([]);
			expect(second.uuids).toStrictEqual(first.uuids);
		});
	});

	describe('a new game that starts from a position', () => {
		async function savedPosition(owner: User): Promise<string> {
			const node = positionNode();
			const { uuids } = await pushPositionsUseCase.execute(owner, { positions: [node] });

			return uuids[node.clientRef] ?? '';
		}

		function fromPosition(startPositionUuid: string) {
			return gameNode({
				startPositionUuid,
				startFen: AFTER_E4_E5,
				record: ['g1f3'],
			});
		}

		it('is refused when it does not start where its position stands', async () => {
			const node = gameNode({ startPositionUuid: await savedPosition(user) });

			const result = await useCase.execute(user, { games: [node] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'startFen is not the fen of startPositionUuid' },
			]);
		});

		it('goes up without the link when its position is gone', async () => {
			const result = await useCase.execute(user, { games: [fromPosition(GONE_POSITION)] });

			const [game] = await storedGames();

			expect(result.rejected).toStrictEqual([]);
			expect(game?.startFen).toBe(AFTER_E4_E5);
			expect(game?.startPosition ?? null).toBeNull();
		});

		it('goes up linked although its position was hidden from them in the meantime', async () => {
			const other = await seedUser(entityManager, 'other');
			const start = await savedPosition(other);

			await setProfile(entityManager, other, { positionVisibility: 'nobody' });

			const result = await useCase.execute(user, { games: [fromPosition(start)] });

			expect(result.rejected).toStrictEqual([]);
			expect((await storedGames())[0]?.startPosition?.uuid).toBe(start);
		});

		it('keeps the link of a game already there once its position is hidden from them', async () => {
			const other = await seedUser(entityManager, 'other');
			const start = await savedPosition(other);
			const node = fromPosition(start);

			await setProfile(entityManager, other, { positionVisibility: 'everyone' });
			await useCase.execute(user, { games: [node] });
			await setProfile(entityManager, other, { positionVisibility: 'nobody' });

			const result = await useCase.execute(user, {
				games: [{ ...node, record: ['g1f3', 'b8c6'], updatedAt: LATER_STAMP }],
			});

			const [game] = await storedGames();

			expect(result.rejected).toStrictEqual([]);
			expect(game?.record).toStrictEqual(['g1f3', 'b8c6']);
			expect(game?.startPosition?.uuid).toBe(start);
		});

		it('goes up linked to the position of a friend', async () => {
			const other = await seedUser(entityManager, 'other');
			const start = await savedPosition(other);

			await relate(entityManager, other, user);

			const result = await useCase.execute(user, { games: [fromPosition(start)] });

			expect(result.rejected).toStrictEqual([]);
			expect((await storedGames())[0]?.startPosition?.uuid).toBe(start);
		});

		it('goes up linked to the position it starts from', async () => {
			const start = await savedPosition(user);

			const result = await useCase.execute(user, { games: [fromPosition(start)] });

			expect(result.rejected).toStrictEqual([]);
			expect((await storedGames())[0]?.startPosition?.uuid).toBe(start);
		});
	});

	describe('a new game', () => {
		it('is refused when it claims to be born in the future', async () => {
			const node = gameNode({ createdAt: FUTURE, updatedAt: FUTURE });

			const result = await useCase.execute(user, { games: [node] });

			expect(result.rejected).toStrictEqual([
				{ clientRef: node.clientRef, reason: 'createdAt cannot be in the future' },
			]);
			expect(await storedGames()).toHaveLength(0);
		});

		it('goes up with the owner in the colour they played and a uuid of the server', async () => {
			const node = gameNode({ playerColor: 'black' });

			const result = await useCase.execute(user, { games: [node] });

			const [game] = await storedGames();

			expect(result.uuids).toStrictEqual({ [node.clientRef]: game?.uuid });
			expect(game?.uuid).not.toBe(node.clientRef);
			expect(game?.clientRef).toBe(node.clientRef);
			expect(game?.owner.uuid).toBe(user.uuid);
			expect(game?.white ?? null).toBeNull();
			expect(game?.black?.uuid).toBe(user.uuid);
			expect(game?.receivedAt.toISOString()).toBe(result.receivedAt);
		});

		it('goes up finished, when the rules finished it', async () => {
			const node = gameNode({
				record: FOOLS_MATE,
				status: 'over',
				result: '0-1',
				termination: 'checkmate',
			});

			const result = await useCase.execute(user, { games: [node] });

			expect(result.rejected).toStrictEqual([]);
			expect((await storedGames())[0]?.termination).toBe('checkmate');
		});

		it('goes up imported, with nobody playing it and its headers', async () => {
			const node = importedNode({ timeControl: '600', elapsedMs: [1_000, 3_000, 4_000] });

			await useCase.execute(user, { games: [node] });

			const [game] = await storedGames();

			expect(game?.elapsedMs).toStrictEqual(node.elapsedMs);
			expect(game?.white ?? null).toBeNull();
			expect(game?.black ?? null).toBeNull();
			expect(game?.record).toStrictEqual(node.record);
			expect(game?.headers).toStrictEqual(node.headers);
			expect(game?.importKey).toBe(node.importKey);
		});
	});
});
