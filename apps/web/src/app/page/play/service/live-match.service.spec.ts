import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import type { DrawOffer, LiveGame } from '@chesspecker/api-definitions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_MOVE_SPEED } from '@app/definition/move-speed.type';
import { I18n } from '@app/i18n';
import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { GAME_DATA } from '@app/page/play/service/game.resolver';
import { LiveMatchService } from '@app/page/play/service/live-match.service';
import { MATCH_OPPONENT } from '@app/page/play/service/match-opponent';
import { MatchStore } from '@app/page/play/store/match.store';
import { ApiSocketService } from '@app/service/api-socket.service';
import { BoardPreferenceService } from '@app/service/board-preference.service';
import { NotificationService } from '@app/service/notification.service';
import { SessionStore } from '@app/store/session.store';
import { GAME_UPDATED, gameDetail, liveGame } from '@app/testing/game.harness';
import { fakeLiveSocket } from '@app/testing/live-socket.harness';
import { OpenedGame } from '@app/use-case/open-game.use-case';

const OPENED: OpenedGame = {
	kind: 'seen',
	game: gameDetail({
		kind: 'friend',
		record: [],
		black: { kind: 'user', user: { uuid: 'uuid-bob', username: 'bob', avatar: null } },
	}),
};

async function flush(): Promise<void> {
	TestBed.tick();
	await vi.advanceTimersByTimeAsync(0);
	TestBed.tick();
}

function rivalAway(claimAtMs: number | null, nowMs: number): LiveGame {
	return liveGame({
		nowMs,
		presence: {
			white: { state: 'away', claimAtMs },
			black: { state: 'here', claimAtMs: null },
		},
	});
}

function offered(over: Partial<DrawOffer>): LiveGame {
	return liveGame({ drawOffer: { by: 'white', at: 0, status: 'pending', ...over } });
}

async function openAs(uuid: string, opened = OPENED, isConnected = true) {
	const socket = fakeLiveSocket();

	TestBed.configureTestingModule({
		providers: [
			FriendOpponent,
			LiveMatchService,
			MatchStore,
			{ provide: MATCH_OPPONENT, useExisting: FriendOpponent },
			{ provide: ActivatedRoute, useValue: { snapshot: { data: { [GAME_DATA]: opened } } } },
			{ provide: ApiSocketService, useValue: socket },
			{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
			{ provide: NotificationService, useValue: { notify: vi.fn() } },
			{ provide: SessionStore, useValue: { user: signal({ uuid, username: uuid }) } },
		],
	});

	const live = TestBed.inject(LiveMatchService);
	const store = TestBed.inject(MatchStore);

	socket.isConnected.set(isConnected);
	socket.request.mockResolvedValueOnce({ kind: 'done', game: liveGame() });
	live.open();
	await flush();

	return { live, store, socket };
}

describe('LiveMatchService', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	it('puts each player on their side of the board', async () => {
		const { live, store } = await openAs('uuid-bob');

		expect(live.top()).toMatchObject({ user: { username: 'ada' }, isRunning: true });
		expect(live.bottom()).toMatchObject({ user: { username: 'bob' }, isRunning: false });

		store.flipBoard();

		expect(live.top().user.username).toBe('bob');
	});

	it('only shows the copy of the device, with its date, until the server answers', async () => {
		const copy: OpenedGame = { ...OPENED, playerColor: 'white', savedAt: GAME_UPDATED };
		const { live, store, socket } = await openAs('uuid-ada', copy, false);

		expect(live.copyDate()).toEqual(GAME_UPDATED);
		expect(store.canMove()).toBe(false);

		socket.isConnected.set(true);
		await flush();

		expect(live.copyDate()).toBeUndefined();
		expect(store.canMove()).toBe(true);

		socket.isConnected.set(false);
		await flush();

		expect(live.copyDate()).toBeUndefined();
		expect(store.canMove()).toBe(true);
	});

	it('stops the clocks at the move on the board until the server answers', async () => {
		const copy: OpenedGame = {
			kind: 'seen',
			game: gameDetail({
				kind: 'friend',
				timeControl: '600',
				black: { kind: 'user', user: { uuid: 'uuid-bob', username: 'bob', avatar: null } },
			}),
			playerColor: 'white',
			timing: { elapsedMs: [2_000, 5_000], nowMs: 60_000 },
		};
		const { live, store, socket } = await openAs('uuid-ada', copy, false);

		expect(live.top().time).toEqual({ reading: 'still', ms: 597_000 });
		expect(live.bottom()).toMatchObject({
			time: { reading: 'still', ms: 598_000 },
			isRunning: false,
		});

		store.rewind();

		expect(live.top().time).toEqual({ reading: 'still', ms: 600_000 });

		socket.isConnected.set(true);
		await flush();

		expect(live.bottom()).toMatchObject({ time: { reading: 'live' }, isRunning: true });
	});

	it('opens with the move without an answer on the board, and lets the server decide', async () => {
		const left: OpenedGame = {
			...OPENED,
			playerColor: 'white',
			savedAt: GAME_UPDATED,
			timing: { elapsedMs: [], nowMs: 0 },
			unanswered: {
				move: { known: 0, move: 'e2e4', playedAt: GAME_UPDATED },
				explorations: [{ index: 2, exploration: { at: 1, events: ['c7c5'] } }],
			},
		};
		const { live, store, socket } = await openAs('uuid-ada', left, false);

		expect(live.isMoveUnanswered()).toBe(true);
		expect(store.record()).toEqual(['e2e4']);
		expect(store.explorations()).toEqual([{ at: 1, events: ['c7c5'] }]);

		socket.request.mockResolvedValueOnce({ kind: 'refused', reason: 'stale', game: liveGame() });
		socket.isConnected.set(true);
		await flush();

		expect(live.isMoveUnanswered()).toBe(false);
		expect(store.record()).toEqual([]);
	});

	it('keeps the real clocks while looking at an earlier move', async () => {
		const { live, store, socket } = await openAs('uuid-bob');

		socket.push(
			'live-game:changed',
			liveGame({ record: ['e2e4'], elapsedMs: [4_000], nowMs: 4_000 }),
		);
		await flush();
		store.rewind();

		expect(live.top().time).toEqual({ reading: 'live', ms: 596_000 });
	});

	it('takes back a move that the server refuses', async () => {
		const { store } = await openAs('uuid-ada');

		store.selectSquare('e2');
		store.selectSquare('e4');

		expect(store.record()).toEqual(['e2e4']);

		await flush();

		expect(store.record()).toEqual([]);
		expect(store.canMove()).toBe(true);
	});

	it('plays on the board what the rival plays', async () => {
		const { live, store, socket } = await openAs('uuid-bob');

		expect(store.canMove()).toBe(false);
		expect(live.headline().key).toBe(I18n.match.LIVE_RIVAL_TURN);

		socket.push(
			'live-game:changed',
			liveGame({ record: ['e2e4'], elapsedMs: [1_000], nowMs: 1_000 }),
		);
		await flush();

		expect(store.moves().map(({ san }) => san)).toEqual(['e4']);
		expect(store.canMove()).toBe(true);
		expect(live.headline().key).toBe(I18n.match.YOUR_MOVE);
	});

	it('ends the game with what the server says, and exports it so', async () => {
		const { live, store, socket } = await openAs('uuid-bob');

		socket.push(
			'live-game:changed',
			liveGame({ status: 'over', result: '0-1', termination: 'timeout', nowMs: 600_000 }),
		);
		await flush();

		expect(store.isFinished()).toBe(true);
		expect(live.headline().key).toBe(I18n.match.LIVE_TIMEOUT_WON);
		expect(live.top()).toMatchObject({ time: { reading: 'still', ms: 0 }, isRunning: false });
		expect(live.detail()).toMatchObject({ result: '0-1', termination: 'timeout' });
	});

	it('says where the rival is, and nothing of oneself', async () => {
		const { live, socket } = await openAs('uuid-bob');

		socket.push('live-game:changed', rivalAway(null, 0));

		expect(live.top().presence).toBe('away');
		expect(live.bottom().presence).toBe('here');
		expect(live.claimWait()).toBeUndefined();

		socket.isConnected.set(false);

		expect(live.top().presence).toBe('here');
	});

	it('lets the victory be claimed when the margin is over', async () => {
		const { live, socket } = await openAs('uuid-bob');

		socket.push('live-game:changed', rivalAway(60_000, 58_500));

		expect(live.claimWait()).toBe('0:02');
		expect(live.canClaim()).toBe(false);

		await vi.advanceTimersByTimeAsync(2_000);

		expect(live.claimWait()).toBeUndefined();
		expect(live.canClaim()).toBe(true);
	});

	it('tells the draw offered from the one received', async () => {
		const { live, socket } = await openAs('uuid-bob');

		expect(live.canOfferDraw()).toBe(true);

		socket.push('live-game:changed', offered({ by: 'white' }));

		expect(live.draw()).toBe('received');
		expect(live.canOfferDraw()).toBe(false);

		socket.push('live-game:changed', offered({ by: 'black' }));

		expect(live.draw()).toBe('sent');
		expect(live.canOfferDraw()).toBe(false);
	});

	it('says that a draw was declined only to whoever offered it', async () => {
		const { live, socket } = await openAs('uuid-bob');

		socket.push('live-game:changed', offered({ by: 'white', status: 'declined' }));

		expect(live.draw()).toBeUndefined();

		socket.push('live-game:changed', offered({ by: 'black', status: 'declined' }));

		expect(live.draw()).toBe('declined');
		expect(live.headline().key).toBe(I18n.match.LIVE_DRAW_DECLINED);
	});
});
