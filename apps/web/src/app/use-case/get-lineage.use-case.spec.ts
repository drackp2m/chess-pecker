import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { GameDetail, Lineage } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GameRow } from '@app/repository/definition/game-schema.interface';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { ApiSdkService } from '@app/service/api-sdk.service';
import {
	GAME_RECEIVED,
	INITIAL_FEN,
	SERVER_GAME,
	configureGameDatabase,
	friendGameRow,
	gameRow,
	liveGameRow,
	positionRow,
	seedFriendGames,
	seedGames,
	seedPositions,
} from '@app/testing/game.harness';
import { GetLineageUseCase } from '@app/use-case/get-lineage.use-case';

const SYNCED = new Date(GAME_RECEIVED);

const FRIEND_GAME: GameDetail = {
	uuid: 'friend-game',
	createdAt: GAME_RECEIVED,
	kind: 'engine',
	white: { kind: 'anonymous' },
	black: { kind: 'label', label: null },
	startFen: INITIAL_FEN,
	record: ['e2e4', 'e7e5'],
	status: 'playing',
	result: null,
	termination: null,
};

const FRIEND_LINEAGE: Lineage = {
	links: [{ entity: 'game', game: FRIEND_GAME }],
	hasMore: false,
};

interface Options {
	readonly games?: readonly GameRow[];
	readonly positions?: readonly PositionRow[];
	readonly answer?: () => Promise<Lineage>;
}

async function configure(options: Options = {}) {
	const answer = options.answer ?? (() => Promise.resolve(FRIEND_LINEAGE));
	const game = vi.fn((_route: string, _options: object) => answer());
	const position = vi.fn((_route: string, _options: object) => answer());
	const repository = configureGameDatabase([
		{ provide: ApiSdkService, useValue: { GET: { game, position } } },
	]);

	await seedGames(repository, options.games ?? []);
	await seedPositions(options.positions ?? []);

	return { game, position, lineage: TestBed.inject(GetLineageUseCase) };
}

describe('GetLineageUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('gives the stretch on the device when the rest cannot be reached', async () => {
		const { lineage } = await configure({
			positions: [positionRow({ sourceGameUuid: 'friend-game', sourceAt: 2 })],
			answer: () => Promise.reject(new Error('offline')),
		});

		await expect(
			lineage.execute({ entity: 'position', uuid: 'position-1' }),
		).resolves.toMatchObject({
			steps: [{ entity: 'position', uuid: 'position-1' }],
			isCut: true,
			hasMore: false,
		});
	});

	it.each([401, 500])(
		'does not take for gone what the server answers with a %i',
		async (status) => {
			const { lineage } = await configure({
				positions: [positionRow({ sourceGameUuid: 'lost-game', sourceAt: 2 })],
				answer: () => Promise.reject(new HttpErrorResponse({ status })),
			});

			await expect(
				lineage.execute({ entity: 'position', uuid: 'position-1' }),
			).resolves.toMatchObject({ isCut: true });
		},
	);

	it('ends the path at a position whose game is neither here nor on the server', async () => {
		const { lineage } = await configure({
			positions: [positionRow({ sourceGameUuid: 'lost-game', sourceAt: 2 })],
			answer: () => Promise.reject(new HttpErrorResponse({ status: 404 })),
		});

		await expect(
			lineage.execute({ entity: 'position', uuid: 'position-1' }),
		).resolves.toMatchObject({
			steps: [{ uuid: 'position-1', isLinked: true }],
			isCut: false,
			hasMore: false,
		});
	});

	it('walks a path that is whole on the device without asking the server', async () => {
		const { lineage, game, position } = await configure({
			games: [
				gameRow({ startPositionUuid: 'position-0' }),
				gameRow({ uuid: 'game-0', clientRef: 'game-0' }),
			],
			positions: [
				positionRow({ sourceGameUuid: 'game-1', sourceAt: 1, sourceMoves: ['c7c5'] }),
				positionRow({
					uuid: 'position-0',
					clientRef: 'position-0',
					sourceGameUuid: 'game-0',
					sourceAt: 2,
				}),
			],
		});

		await expect(
			lineage.execute({ entity: 'position', uuid: 'position-1' }),
		).resolves.toMatchObject({
			steps: [
				{ uuid: 'position-1', owner: { kind: 'self' }, isExplored: true },
				{ uuid: 'game-1', white: { kind: 'self' }, moveCount: 2 },
				{ uuid: 'position-0', isExplored: false },
				{ uuid: 'game-0' },
			],
			isCut: false,
			hasMore: false,
		});
		expect(game).not.toHaveBeenCalled();
		expect(position).not.toHaveBeenCalled();
	});

	it('finds on the device a finished game with a friend', async () => {
		const { lineage, game } = await configure({
			positions: [positionRow({ sourceGameUuid: SERVER_GAME, sourceAt: 2 })],
		});

		await seedFriendGames([friendGameRow()]);

		await expect(
			lineage.execute({ entity: 'position', uuid: 'position-1' }),
		).resolves.toMatchObject({
			steps: [{ uuid: 'position-1' }, { uuid: SERVER_GAME, kind: 'friend' }],
			isCut: false,
		});
		expect(game).not.toHaveBeenCalled();
	});

	it('goes on from a game with a friend to the saved position it started from', async () => {
		const { lineage, position } = await configure();

		await seedFriendGames([friendGameRow({ startPositionUuid: 'friend-start' })]);
		await lineage.execute({ entity: 'game', uuid: SERVER_GAME });

		expect(position).toHaveBeenCalledWith('/:uuid/lineage', {
			path: { uuid: 'friend-start' },
			query: { via: SERVER_GAME },
		});
	});

	it('finds on the device a game with a friend still being played', async () => {
		const { lineage, game } = await configure({
			positions: [positionRow({ sourceGameUuid: SERVER_GAME, sourceAt: 2 })],
		});

		await seedFriendGames([liveGameRow({ record: ['e2e4', 'e7e5'] })]);

		await expect(
			lineage.execute({ entity: 'position', uuid: 'position-1' }),
		).resolves.toMatchObject({
			steps: [{ uuid: 'position-1' }, { uuid: SERVER_GAME, kind: 'friend', status: 'playing' }],
			isCut: false,
		});
		expect(game).not.toHaveBeenCalled();
	});

	it('follows a link that names its game by the uuid it had before going up', async () => {
		const { lineage } = await configure({
			games: [gameRow({ uuid: 'server-game', clientRef: 'game-1', syncedAt: SYNCED })],
			positions: [positionRow({ sourceGameUuid: 'game-1', sourceAt: 2 })],
		});

		const { steps } = await lineage.execute({ entity: 'position', uuid: 'position-1' });

		expect(steps.map((step) => step.uuid)).toEqual(['position-1', 'server-game']);
	});

	it('asks for the rest through the position once the server has it', async () => {
		const { lineage, game } = await configure({
			positions: [
				positionRow({
					syncedAt: SYNCED,
					sourceGameUuid: 'friend-game',
					sourceAt: 2,
					sourceVia: 'friend-position',
				}),
			],
		});

		const { steps } = await lineage.execute({ entity: 'position', uuid: 'position-1' });

		expect(game).toHaveBeenCalledWith('/:uuid/lineage', {
			path: { uuid: 'friend-game' },
			query: { via: 'position-1' },
		});
		expect(steps).toMatchObject([
			{ uuid: 'position-1' },
			{ uuid: 'friend-game', via: 'position-1', white: { kind: 'anonymous' } },
		]);
	});

	it('asks for the rest through the link it was saved from while the position waits to go up', async () => {
		const { lineage, game } = await configure({
			positions: [
				positionRow({
					sourceGameUuid: 'friend-game',
					sourceAt: 2,
					sourceVia: 'friend-position',
				}),
			],
		});

		await lineage.execute({ entity: 'position', uuid: 'position-1' });

		expect(game).toHaveBeenCalledWith('/:uuid/lineage', {
			path: { uuid: 'friend-game' },
			query: { via: 'friend-position' },
		});
	});

	it('asks for the whole path of something that is not on the device', async () => {
		const { lineage, game } = await configure();

		await expect(lineage.execute({ entity: 'game', uuid: 'friend-game' })).resolves.toMatchObject({
			steps: [{ uuid: 'friend-game', via: 'friend-game' }],
			isCut: false,
		});
		expect(game).toHaveBeenCalledWith('/:uuid/lineage', {
			path: { uuid: 'friend-game' },
			query: {},
		});
	});
});
