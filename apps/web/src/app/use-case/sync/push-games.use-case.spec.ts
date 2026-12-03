import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type {
	GameSyncClash,
	PushBatchResult,
	PushGamesRequest,
} from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository } from '@app/repository/game.repository';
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
import {
	AdoptServerGameUseCase,
	GameAdoptOutcome,
} from '@app/use-case/sync/adopt-server-game.use-case';
import { PushGamesUseCase } from '@app/use-case/sync/push-games.use-case';

const GAME_RECEIVED_AT = new Date(GAME_RECEIVED);

const LATER = new Date('2026-12-02T20:00:00.000Z');

const OTHER_SERVER_GAME = '7c6b5a4d-3e2f-4a1b-8c9d-0e1f2a3b4c5d';

const CLASH: GameSyncClash = { entity: 'game', clientRef: 'game-1', uuid: SERVER_GAME };

type Send = (request: PushGamesRequest) => Promise<PushBatchResult>;

interface Options {
	readonly games?: readonly GameRow[];
	readonly send?: Send;
	readonly adopted?: GameAdoptOutcome;
}

function pushed(confirmed: number, rejected: number, interrupted = false, waiting = 0) {
	return { confirmed, rejected, interrupted, waiting };
}

function answeredWith(status: number, error: unknown = null): HttpErrorResponse {
	return new HttpErrorResponse({ status, error });
}

function accepted(uuids: Record<string, string>, rejected: PushBatchResult['rejected'] = []) {
	return { receivedAt: GAME_RECEIVED, uuids, rejected };
}

async function configure(options: Options = {}) {
	const post = vi.fn((_route: string, request: { params: PushGamesRequest }) =>
		(options.send ?? (() => Promise.resolve(accepted({ 'game-1': SERVER_GAME }))))(request.params),
	);
	const adopt = {
		execute: vi.fn(async (clash: GameSyncClash) => {
			await TestBed.inject(GameRepository).delete('game', clash.clientRef);

			return options.adopted ?? 'adopted';
		}),
	};
	const repository = configureGameDatabase([
		{ provide: ApiSdkService, useValue: { POST: { sync: post } } },
		{ provide: AdoptServerGameUseCase, useValue: adopt },
	]);

	await seedGames(repository, options.games ?? [gameRow()]);

	return { post, adopt, repository, push: TestBed.inject(PushGamesUseCase) };
}

describe('PushGamesUseCase', () => {
	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('sends nothing while no game is waiting to go up', async () => {
		const { pendingSince: _pending, ...synced } = gameRow({ syncedAt: GAME_RECEIVED_AT });
		const { push, post } = await configure({ games: [synced] });

		await expect(push.execute()).resolves.toEqual(pushed(0, 0));
		expect(post).not.toHaveBeenCalled();
	});

	it('holds back, and counts, a game whose start position has not gone up yet', async () => {
		const { push, post } = await configure({
			games: [gameRow({ startPositionUuid: 'position-1' })],
		});

		await seedPositions([positionRow()]);

		await expect(push.execute()).resolves.toEqual(pushed(0, 0, false, 1));
		expect(post).not.toHaveBeenCalled();
	});

	it('refuses here a game whose start position the server refused', async () => {
		const { push, post, repository } = await configure({
			games: [gameRow({ startPositionUuid: 'position-1' })],
		});
		const { pendingSince: _pending, ...refused } = positionRow({
			rejectedAt: LATER,
			rejectedReason: 'fen is not a valid position',
		});

		await seedPositions([refused]);

		await expect(push.execute()).resolves.toEqual(pushed(0, 1));
		expect(post).not.toHaveBeenCalled();
		await expect(repository.find('game', 'game-1')).resolves.toMatchObject({
			rejectedReason: 'its start position was refused',
		});
	});

	it('names the start position by the uuid the server gave it', async () => {
		const { pendingSince: _pending, ...synced } = positionRow({
			uuid: SERVER_POSITION,
			syncedAt: new Date(GAME_RECEIVED),
		});
		const { push, post } = await configure({
			games: [gameRow({ startPositionUuid: 'position-1' })],
		});

		await seedPositions([synced]);
		await push.execute();

		expect(post.mock.calls[0]?.[1].params.games).toEqual([
			expect.objectContaining({ startPositionUuid: SERVER_POSITION }),
		]);
	});

	it('sends the start position as it is when it is not on this device', async () => {
		const { push, post } = await configure({
			games: [gameRow({ startPositionUuid: SERVER_POSITION })],
		});

		await push.execute();

		expect(post.mock.calls[0]?.[1].params.games).toEqual([
			expect.objectContaining({ startPositionUuid: SERVER_POSITION }),
		]);
	});

	it('leaves the games waiting when the server cannot be reached, after the backoff', async () => {
		const { push, post, repository } = await configure({
			send: () => Promise.reject(answeredWith(0)),
		});

		vi.useFakeTimers({ toFake: ['setTimeout'] });

		const report = push.execute();

		for (const backoff of SyncPolicy.retryBackoffMs) {
			await vi.waitFor(() => {
				expect(vi.getTimerCount()).toBe(1);
			});
			await vi.advanceTimersByTimeAsync(backoff);
		}

		await expect(report).resolves.toEqual(pushed(0, 0, true));
		vi.useRealTimers();
		expect(post).toHaveBeenCalledTimes(SyncPolicy.retryBackoffMs.length + 1);
		await expect(repository.find('game', 'game-1')).resolves.toEqual(gameRow());
	});

	it('stops without touching the games when the server asks for a newer model', async () => {
		const { push, post, repository } = await configure({
			send: () => Promise.reject(answeredWith(426)),
		});

		await expect(push.execute()).resolves.toEqual(pushed(0, 0));
		expect(post).toHaveBeenCalledTimes(1);
		await expect(repository.find('game', 'game-1')).resolves.toEqual(gameRow());
	});

	it('refuses the whole batch when the server will never take it', async () => {
		const { push, repository } = await configure({
			games: [gameRow(), gameRow({ uuid: 'game-2', clientRef: 'game-2' })],
			send: () => Promise.reject(answeredWith(413)),
		});

		await expect(push.execute()).resolves.toMatchObject({ rejected: 2 });

		const refused = await repository.find('game', 'game-2');

		expect(refused).toMatchObject({ rejectedReason: 'HTTP 413' });
		expect(refused?.rejectedAt).toBeInstanceOf(Date);
		expect(refused).not.toHaveProperty('pendingSince');
	});

	it('does not refuse a game that changed while the batch was on its way', async () => {
		const { push, repository } = await configure({
			send: async () => {
				await TestBed.inject(GameRepository).upsert('game', gameRow({ updatedAt: LATER }));

				throw answeredWith(400);
			},
		});

		await expect(push.execute()).resolves.toMatchObject({ rejected: 0 });
		await expect(repository.find('game', 'game-1')).resolves.toEqual(gameRow({ updatedAt: LATER }));
	});

	it('adopts the game that clashed and goes on with the rest', async () => {
		const { push, post, adopt } = await configure({
			games: [gameRow(), gameRow({ uuid: 'game-2', clientRef: 'game-2', pendingSince: LATER })],
			send: (request) =>
				request.games.some((game) => 'game-1' === game.clientRef)
					? Promise.reject(answeredWith(409, { clash: CLASH }))
					: Promise.resolve(accepted({ 'game-2': OTHER_SERVER_GAME })),
		});

		await expect(push.execute()).resolves.toEqual(pushed(1, 0));
		expect(adopt.execute).toHaveBeenCalledWith(CLASH);
		expect(post).toHaveBeenCalledTimes(2);
	});

	it('stops when a clash does not say which game it was', async () => {
		const { push, post, adopt } = await configure({
			send: () => Promise.reject(answeredWith(409)),
		});

		await expect(push.execute()).resolves.toEqual(pushed(0, 0));
		expect(adopt.execute).not.toHaveBeenCalled();
		expect(post).toHaveBeenCalledTimes(1);
	});

	it('ends the pass cut when the game that clashed cannot be brought down', async () => {
		const { push } = await configure({
			send: () => Promise.reject(answeredWith(409, { clash: CLASH })),
			adopted: 'unreachable',
		});

		await expect(push.execute()).resolves.toMatchObject({ interrupted: true });
	});

	it('moves each game to the uuid the server gave it, sealed, keeping its retry key', async () => {
		const { push, repository } = await configure();

		await expect(push.execute()).resolves.toEqual(pushed(1, 0));

		const { pendingSince: _pending, ...sent } = gameRow();

		await expect(repository.find('game', 'game-1')).resolves.toBeUndefined();
		await expect(repository.find('game', SERVER_GAME)).resolves.toEqual({
			...sent,
			uuid: SERVER_GAME,
			syncedAt: new Date(GAME_RECEIVED),
		});
	});

	it('keeps a game that changed while it was on its way waiting, under its new uuid', async () => {
		const { push, post, repository } = await configure({
			send: async () => {
				if (1 < post.mock.calls.length) {
					throw answeredWith(426);
				}

				await TestBed.inject(GameRepository).upsert('game', gameRow({ updatedAt: LATER }));

				return accepted({ 'game-1': SERVER_GAME });
			},
		});

		await push.execute();

		await expect(repository.find('game', SERVER_GAME)).resolves.toMatchObject({
			updatedAt: LATER,
			pendingSince: gameRow().pendingSince,
			syncedAt: new Date(GAME_RECEIVED),
		});
	});

	it('sends a game that changed while it was on its way again, by its new uuid', async () => {
		const { push, post } = await configure({
			send: async () => {
				if (1 === post.mock.calls.length) {
					await TestBed.inject(GameRepository).upsert('game', gameRow({ updatedAt: LATER }));
				}

				return accepted({ 'game-1': SERVER_GAME });
			},
		});

		await expect(push.execute()).resolves.toEqual(pushed(2, 0));
		expect(post.mock.calls[1]?.[1].params.games).toEqual([
			expect.objectContaining({
				uuid: SERVER_GAME,
				clientRef: 'game-1',
				updatedAt: LATER.toISOString(),
			}),
		]);
	});

	it('marks refused, with its reason, a game the server rejected', async () => {
		const { push, repository } = await configure({
			send: () =>
				Promise.resolve(accepted({}, [{ clientRef: 'game-1', reason: 'illegal-move at 1' }])),
		});

		await expect(push.execute()).resolves.toEqual(pushed(0, 1));
		await expect(repository.find('game', 'game-1')).resolves.toMatchObject({
			rejectedReason: 'illegal-move at 1',
		});
	});

	it('stops when an answer settles no game at all', async () => {
		const { push, post } = await configure({ send: () => Promise.resolve(accepted({})) });

		await push.execute();

		expect(post).toHaveBeenCalledTimes(1);
	});
});
