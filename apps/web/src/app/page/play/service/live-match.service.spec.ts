import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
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
import { gameDetail, liveGame } from '@app/testing/game.harness';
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

async function openAs(uuid: string) {
	const socket = fakeLiveSocket();

	TestBed.configureTestingModule({
		providers: [
			FriendOpponent,
			LiveMatchService,
			MatchStore,
			{ provide: MATCH_OPPONENT, useExisting: FriendOpponent },
			{ provide: ActivatedRoute, useValue: { snapshot: { data: { [GAME_DATA]: OPENED } } } },
			{ provide: ApiSocketService, useValue: socket },
			{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
			{ provide: NotificationService, useValue: { notify: vi.fn() } },
			{ provide: SessionStore, useValue: { user: signal({ uuid, username: uuid }) } },
		],
	});

	const live = TestBed.inject(LiveMatchService);
	const store = TestBed.inject(MatchStore);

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
		expect(live.top()).toMatchObject({ leftMs: 0, isRunning: false });
		expect(live.detail()).toMatchObject({ result: '0-1', termination: 'timeout' });
	});
});
