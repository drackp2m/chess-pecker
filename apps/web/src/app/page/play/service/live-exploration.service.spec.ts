import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { LiveGame, LiveGameReply } from '@chesspecker/api-definitions';
import { ChessExploration } from '@chesspecker/chess';
import { Subject, firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { LiveExplorationService } from '@app/page/play/service/live-exploration.service';
import { MatchStore } from '@app/page/play/store/match.store';
import { UnansweredExploration } from '@app/repository/definition/friend-game-schema.interface';
import { ApiSocketService } from '@app/service/api-socket.service';
import { SERVER_GAME, liveGame } from '@app/testing/game.harness';
import { fakeLiveSocket } from '@app/testing/live-socket.harness';

const FIRST: ChessExploration = { at: 1, events: ['c7c5'] };

const LONGER: ChessExploration = { at: 1, events: ['c7c5', 'g1f3'] };

const SECOND: ChessExploration = { at: 1, events: [-1, 'd2d4'] };

function done(...explorations: ChessExploration[]): LiveGameReply {
	return { kind: 'done', game: liveGame({ explorations }) };
}

function refused(reason: 'stale' | 'invalid', ...explorations: ChessExploration[]): LiveGameReply {
	return { kind: 'refused', reason, game: liveGame({ explorations }) };
}

function sentAt(index: number, exploration: ChessExploration): unknown[] {
	return ['live-game:explore', { uuid: SERVER_GAME, index, exploration }];
}

async function flush(): Promise<void> {
	TestBed.tick();
	await new Promise((resolve) => {
		setTimeout(resolve);
	});
}

function setup(
	game: LiveGame | undefined = liveGame(),
	unanswered: readonly UnansweredExploration[] = [],
) {
	const socket = fakeLiveSocket();
	const explorations = signal<readonly ChessExploration[]>(
		unanswered.map(({ exploration }) => exploration),
	);
	const settled = signal<LiveGame | undefined>(game);

	TestBed.configureTestingModule({
		providers: [
			LiveExplorationService,
			{ provide: MatchStore, useValue: { explorations } },
			{
				provide: FriendOpponent,
				useValue: { settled, game: () => game, isConnected: socket.isConnected },
			},
			{ provide: ApiSocketService, useValue: socket },
		],
	});

	const service = TestBed.inject(LiveExplorationService);

	service.watch(SERVER_GAME, unanswered);

	return { service, socket, explorations, settled };
}

describe('LiveExplorationService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('sends nothing while nothing is explored', async () => {
		const { socket } = setup();

		await flush();

		expect(socket.request).not.toHaveBeenCalled();
	});

	it('sends nothing once the game is over', async () => {
		const { socket, explorations } = setup(liveGame({ status: 'over' }));

		explorations.set([FIRST]);
		await flush();

		expect(socket.request).not.toHaveBeenCalled();
	});

	it('waits for the move on its way before sending what is explored after it', async () => {
		const { socket, explorations, settled } = setup();

		settled.set(undefined);
		explorations.set([FIRST]);
		await flush();

		expect(socket.request).not.toHaveBeenCalled();

		socket.request.mockResolvedValue(done(FIRST));
		settled.set(liveGame({ record: ['e2e4'] }));
		await flush();

		expect(socket.request.mock.calls).toEqual([sentAt(0, FIRST)]);
	});

	it('sends what was explored without a connection once it is back', async () => {
		const { socket, explorations } = setup();

		socket.isConnected.set(false);
		explorations.set([FIRST, SECOND]);
		await flush();

		expect(socket.request).not.toHaveBeenCalled();

		socket.request.mockResolvedValueOnce(done(FIRST));
		socket.request.mockResolvedValueOnce(done(FIRST, SECOND));
		socket.isConnected.set(true);
		await flush();

		expect(socket.request.mock.calls).toEqual([sentAt(0, FIRST), sentAt(1, SECOND)]);
	});

	it('sends again what was cut on its way, in the same place', async () => {
		const { socket, explorations } = setup();

		socket.request.mockRejectedValueOnce(new Error('timeout'));
		explorations.set([FIRST]);
		await flush();
		socket.isConnected.set(false);
		await flush();
		socket.request.mockResolvedValue(done(FIRST));
		socket.isConnected.set(true);
		await flush();

		expect(socket.request.mock.calls).toEqual([sentAt(0, FIRST), sentAt(0, FIRST)]);
	});

	it('adds them after those that were already kept, and extends the open one', async () => {
		const { socket, explorations } = setup(liveGame({ explorations: [SECOND] }));

		socket.request.mockResolvedValueOnce(done(SECOND, FIRST));
		explorations.set([FIRST]);
		await flush();
		socket.request.mockResolvedValueOnce(done(SECOND, LONGER));
		explorations.set([LONGER]);
		await flush();

		expect(socket.request.mock.calls).toEqual([sentAt(1, FIRST), sentAt(1, LONGER)]);
	});

	it('says which ones have no answer yet, with the place of the ones that had one', async () => {
		const { service, socket, explorations } = setup();

		socket.request.mockResolvedValueOnce(done(FIRST));
		explorations.set([FIRST]);
		await flush();

		expect(service.unanswered()).toEqual([]);

		socket.isConnected.set(false);
		explorations.set([LONGER, SECOND]);

		expect(service.unanswered()).toEqual([
			{ index: 0, exploration: LONGER },
			{ exploration: SECOND },
		]);
	});

	it('sends in their place the ones left without an answer the last time', async () => {
		const left = [{ index: 0, exploration: LONGER }, { exploration: SECOND }];
		const { socket } = setup(liveGame({ explorations: [FIRST] }), left);

		socket.request.mockResolvedValueOnce(done(LONGER));
		socket.request.mockResolvedValueOnce(done(LONGER, SECOND));
		await flush();

		expect(socket.request.mock.calls).toEqual([sentAt(0, LONGER), sentAt(1, SECOND)]);
	});

	it('sends one at a time, with the last thing explored meanwhile', async () => {
		const { socket, explorations } = setup();
		const answer = new Subject<LiveGameReply>();

		socket.request.mockReturnValueOnce(firstValueFrom(answer));
		explorations.set([{ at: 1, events: [] }]);
		await flush();
		explorations.set([FIRST]);
		await flush();
		explorations.set([LONGER]);
		await flush();

		expect(socket.request).toHaveBeenCalledTimes(1);

		socket.request.mockResolvedValueOnce(done(LONGER));
		answer.next(done({ at: 1, events: [] }));
		await flush();

		expect(socket.request.mock.calls).toEqual([
			sentAt(0, { at: 1, events: [] }),
			sentAt(0, LONGER),
		]);
	});

	it('moves to the next free place when another device took its own', async () => {
		const { socket, explorations } = setup();

		socket.request.mockResolvedValueOnce(refused('stale', SECOND));
		socket.request.mockResolvedValueOnce(done(SECOND, FIRST));
		explorations.set([FIRST]);
		await flush();

		expect(socket.request.mock.calls).toEqual([sentAt(0, FIRST), sentAt(1, FIRST)]);
	});

	it('leaves aside the one the server does not take and goes on with the next', async () => {
		const { socket, explorations } = setup();

		socket.request.mockResolvedValueOnce(refused('invalid'));
		socket.request.mockResolvedValueOnce(done(SECOND));
		explorations.set([FIRST, SECOND]);
		await flush();

		expect(socket.request.mock.calls).toEqual([sentAt(0, FIRST), sentAt(0, SECOND)]);
	});

	it('stops when the server fails, until something else is explored', async () => {
		const { socket, explorations } = setup();

		explorations.set([FIRST]);
		await flush();

		expect(socket.request).toHaveBeenCalledTimes(1);

		socket.request.mockResolvedValueOnce(done(LONGER));
		explorations.set([LONGER]);
		await flush();

		expect(socket.request).toHaveBeenLastCalledWith(...sentAt(0, LONGER));
	});
});
