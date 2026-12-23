import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { PushBatchResult, PushPositionsRequest } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GameRow } from '@app/repository/definition/game-schema.interface';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PositionRepository } from '@app/repository/position.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import {
	GAME_RECEIVED,
	SERVER_GAME,
	SERVER_POSITION,
	configureGameDatabase,
	gameRow,
	positionRow,
	seedGames,
	seedPositions,
} from '@app/testing/game.harness';
import { PushPositionsUseCase } from '@app/use-case/sync/push-positions.use-case';

const LATER = new Date('2026-12-02T20:00:00.000Z');

type Send = (request: PushPositionsRequest) => Promise<PushBatchResult>;

interface Options {
	readonly positions?: readonly PositionRow[];
	readonly games?: readonly GameRow[];
	readonly send?: Send;
}

function pushed(confirmed: number, rejected: number, interrupted = false, waiting = 0) {
	return { confirmed, rejected, interrupted, waiting };
}

function answeredWith(status: number): HttpErrorResponse {
	return new HttpErrorResponse({ status, error: null });
}

function accepted(uuids: Record<string, string>, rejected: PushBatchResult['rejected'] = []) {
	return { receivedAt: GAME_RECEIVED, uuids, rejected };
}

async function configure(options: Options = {}) {
	const send = options.send ?? (() => Promise.resolve(accepted({ 'position-1': SERVER_POSITION })));
	const post = vi.fn((_route: string, request: { params: PushPositionsRequest }) =>
		send(request.params),
	);
	const games = configureGameDatabase([
		{ provide: ApiSdkService, useValue: { POST: { sync: post } } },
	]);

	await seedGames(games, options.games ?? []);
	await seedPositions(options.positions ?? [positionRow()]);

	return {
		post,
		repository: TestBed.inject(PositionRepository),
		push: TestBed.inject(PushPositionsUseCase),
	};
}

describe('PushPositionsUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('sends nothing while no position is waiting to go up', async () => {
		const { pendingSince: _pending, ...synced } = positionRow({ syncedAt: LATER });
		const { push, post } = await configure({ positions: [synced] });

		await expect(push.execute()).resolves.toEqual(pushed(0, 0));
		expect(post).not.toHaveBeenCalled();
	});

	it('holds back, and counts, a position whose game has not gone up yet', async () => {
		const { push, post } = await configure({
			games: [gameRow()],
			positions: [positionRow({ sourceGameUuid: 'game-1', sourceAt: 4 })],
		});

		await expect(push.execute()).resolves.toEqual(pushed(0, 0, false, 1));
		expect(post).not.toHaveBeenCalled();
	});

	it('refuses here a position whose game the server refused', async () => {
		const { pendingSince: _pending, ...refused } = gameRow({
			rejectedAt: LATER,
			rejectedReason: 'illegal-move at 1',
		});
		const { push, post, repository } = await configure({
			games: [refused],
			positions: [positionRow({ sourceGameUuid: 'game-1', sourceAt: 4 })],
		});

		await expect(push.execute()).resolves.toEqual(pushed(0, 1));
		expect(post).not.toHaveBeenCalled();
		await expect(repository.find('position', 'position-1')).resolves.toMatchObject({
			rejectedReason: 'its game was refused',
		});
	});

	it('names the game by the uuid the server gave it', async () => {
		const { pendingSince: _pending, ...synced } = gameRow({
			uuid: SERVER_GAME,
			syncedAt: new Date(GAME_RECEIVED),
		});
		const { push, post } = await configure({
			games: [synced],
			positions: [positionRow({ sourceGameUuid: 'game-1', sourceAt: 4 })],
		});

		await push.execute();

		expect(post.mock.calls[0]?.[1].params.positions).toEqual([
			expect.objectContaining({ sourceGameUuid: SERVER_GAME, sourceAt: 4 }),
		]);
		expect(post.mock.calls[0]?.[1].params.positions[0]).not.toHaveProperty('sourceMoves');
	});

	it('sends with the link the line explored from that step', async () => {
		const { pendingSince: _pending, ...synced } = gameRow({
			uuid: SERVER_GAME,
			syncedAt: new Date(GAME_RECEIVED),
		});
		const { push, post } = await configure({
			games: [synced],
			positions: [positionRow({ sourceGameUuid: 'game-1', sourceAt: 1, sourceMoves: ['c7c5'] })],
		});

		await push.execute();

		expect(post.mock.calls[0]?.[1].params.positions).toEqual([
			expect.objectContaining({ sourceGameUuid: SERVER_GAME, sourceAt: 1, sourceMoves: ['c7c5'] }),
		]);
	});

	it('names a game of somebody else as it is, with the link it was reached through', async () => {
		const { push, post } = await configure({
			positions: [
				positionRow({ sourceGameUuid: SERVER_GAME, sourceAt: 2, sourceVia: SERVER_POSITION }),
			],
		});

		await push.execute();

		expect(post.mock.calls[0]?.[1].params.positions).toEqual([
			expect.objectContaining({ sourceGameUuid: SERVER_GAME, sourceVia: SERVER_POSITION }),
		]);
	});

	it('refuses the whole batch when the server will never take it', async () => {
		const { push, repository } = await configure({
			send: () => Promise.reject(answeredWith(422)),
		});

		await expect(push.execute()).resolves.toEqual(pushed(0, 1));
		await expect(repository.find('position', 'position-1')).resolves.toMatchObject({
			rejectedReason: 'HTTP 422',
		});
	});

	it('stops without touching the positions when the server asks for a newer model', async () => {
		const { push, post, repository } = await configure({
			send: () => Promise.reject(answeredWith(426)),
		});

		await expect(push.execute()).resolves.toEqual(pushed(0, 0));
		expect(post).toHaveBeenCalledTimes(1);
		await expect(repository.find('position', 'position-1')).resolves.toEqual(positionRow());
	});

	it('stops when the server answers with a clash, which a position never has', async () => {
		const { push, post } = await configure({
			send: () => Promise.reject(answeredWith(409)),
		});

		await expect(push.execute()).resolves.toEqual(pushed(0, 0));
		expect(post).toHaveBeenCalledTimes(1);
	});

	it('moves each position to the uuid the server gave it, sealed', async () => {
		const { push, repository } = await configure();

		await expect(push.execute()).resolves.toEqual(pushed(1, 0));

		const { pendingSince: _pending, ...sent } = positionRow();

		await expect(repository.find('position', 'position-1')).resolves.toBeUndefined();
		await expect(repository.find('position', SERVER_POSITION)).resolves.toEqual({
			...sent,
			uuid: SERVER_POSITION,
			syncedAt: new Date(GAME_RECEIVED),
		});
	});

	it('marks refused, with its reason, a position the server rejected', async () => {
		const { push, repository } = await configure({
			send: () =>
				Promise.resolve(accepted({}, [{ clientRef: 'position-1', reason: 'fen is not valid' }])),
		});

		await expect(push.execute()).resolves.toEqual(pushed(0, 1));
		await expect(repository.find('position', 'position-1')).resolves.toMatchObject({
			rejectedReason: 'fen is not valid',
		});
	});
});
