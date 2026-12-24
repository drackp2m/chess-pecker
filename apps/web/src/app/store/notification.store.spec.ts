import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { UserNotification } from '@chesspecker/api-definitions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AppNotification } from '@app/definition/service/notification.interface';
import { I18n } from '@app/i18n';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { ApiSocketService } from '@app/service/api-socket.service';
import { NotificationService } from '@app/service/notification.service';
import { QuietGameService } from '@app/service/quiet-game.service';
import { FriendStore } from '@app/store/friend.store';
import { NotificationStore } from '@app/store/notification.store';
import { SessionStore } from '@app/store/session.store';

const POLL_INTERVAL_MS = 2 * 60 * 1000;

function notice(uuid: string, readAt: string | null = null): UserNotification {
	return {
		uuid,
		type: 'puzzle-share-received',
		actor: { uuid: 'ada', username: 'ada' },
		shareUuid: 'share-uuid',
		gameUuid: null,
		ending: null,
		readAt,
		createdAt: '2026-12-02T10:00:00.000Z',
	};
}

const GAME_OVER: UserNotification = {
	...notice('over'),
	type: 'game-over',
	gameUuid: 'game-1',
	ending: { outcome: 'won', termination: 'resignation' },
};

function setup() {
	let pushed: ((notification: UserNotification) => void) | undefined;

	const list = vi.fn((): Promise<UserNotification[]> => Promise.resolve([]));
	const markRead = vi.fn(() => Promise.resolve());
	const notify = vi.fn(
		(_message: unknown, _options?: Pick<AppNotification, 'action'>): string => 'toast',
	);
	const navigateByUrl = vi.fn(() => Promise.resolve(true));
	const router = { url: '/play', navigateByUrl };
	const friendStore = { isLoaded: signal(false), refresh: vi.fn(() => Promise.resolve()) };
	const sessionStore = { isAuthenticated: signal(false) };
	const isQuiet = signal(false);
	const apiSocket = {
		isConnected: signal(false),
		on: vi.fn((_event: string, listener: (notification: UserNotification) => void) => {
			pushed = listener;

			return () => undefined;
		}),
	};

	TestBed.configureTestingModule({
		providers: [
			{
				provide: ApiSdkService,
				useValue: { GET: { notification: list }, POST: { notification: markRead } },
			},
			{ provide: ApiSocketService, useValue: apiSocket },
			{ provide: NotificationService, useValue: { notify } },
			{ provide: QuietGameService, useValue: { isQuiet } },
			{ provide: SessionStore, useValue: sessionStore },
			{ provide: FriendStore, useValue: friendStore },
			{ provide: Router, useValue: router },
		],
	});

	const store = TestBed.inject(NotificationStore);

	const flush = async (): Promise<void> => {
		TestBed.tick();
		await vi.advanceTimersByTimeAsync(0);
	};

	const push = async (notification: UserNotification): Promise<void> => {
		pushed?.(notification);
		await flush();
	};

	return {
		store,
		list,
		markRead,
		notify,
		router,
		friendStore,
		sessionStore,
		isQuiet,
		apiSocket,
		flush,
		push,
	};
}

describe('NotificationStore', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	it('asks nothing while nobody is signed in', async () => {
		const { list, flush } = setup();

		await flush();
		await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);

		expect(list).not.toHaveBeenCalled();
	});

	it('catches up when the session opens and polls while the socket is down', async () => {
		const { list, sessionStore, flush } = setup();

		sessionStore.isAuthenticated.set(true);
		await flush();

		expect(list).toHaveBeenCalledTimes(1);

		await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);

		expect(list).toHaveBeenCalledTimes(2);
	});

	it('catches up once the socket connects, and stops polling', async () => {
		const { list, sessionStore, apiSocket, flush } = setup();

		sessionStore.isAuthenticated.set(true);
		await flush();
		apiSocket.isConnected.set(true);
		await flush();

		expect(list).toHaveBeenCalledTimes(2);

		await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS * 3);

		expect(list).toHaveBeenCalledTimes(2);
	});

	it('catches up and polls again when the socket drops', async () => {
		const { list, sessionStore, apiSocket, flush } = setup();

		sessionStore.isAuthenticated.set(true);
		apiSocket.isConnected.set(true);
		await flush();
		apiSocket.isConnected.set(false);
		await flush();

		expect(list).toHaveBeenCalledTimes(2);

		await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);

		expect(list).toHaveBeenCalledTimes(3);
	});

	it('asks once more for a catch-up requested while another is out', async () => {
		const { list, sessionStore, apiSocket, flush } = setup();
		let answer!: (notifications: UserNotification[]) => void;

		list.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					answer = resolve;
				}),
		);
		sessionStore.isAuthenticated.set(true);
		await flush();
		apiSocket.isConnected.set(true);
		await flush();

		expect(list).toHaveBeenCalledTimes(1);

		answer([]);
		await flush();

		expect(list).toHaveBeenCalledTimes(2);
	});

	it('ignores a notice pushed with nobody signed in', async () => {
		const { store, notify, push } = setup();

		await push(notice('first'));

		expect(store.notifications()).toEqual([]);
		expect(notify).not.toHaveBeenCalled();
	});

	it('lists and announces a notice pushed over the socket, then marks it read', async () => {
		const { store, notify, markRead, sessionStore, flush, push } = setup();

		sessionStore.isAuthenticated.set(true);
		await flush();
		await push(notice('first'));

		expect(store.notifications()).toEqual([notice('first')]);
		expect(notify).toHaveBeenCalledTimes(1);
		expect(markRead).toHaveBeenCalledWith('/read', { params: { uuids: ['first'] } });
	});

	it('announces a notice only once when a catch-up brings it back unread', async () => {
		const { list, notify, sessionStore, flush, push } = setup();

		sessionStore.isAuthenticated.set(true);
		await flush();
		await push(notice('first'));
		list.mockResolvedValueOnce([notice('first')]);
		await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);

		expect(notify).toHaveBeenCalledTimes(1);
	});

	it('forgets what it announced when the session ends', async () => {
		const { store, notify, sessionStore, flush, push } = setup();

		sessionStore.isAuthenticated.set(true);
		await flush();
		await push(notice('first'));
		sessionStore.isAuthenticated.set(false);
		await flush();

		expect(store.notifications()).toEqual([]);

		sessionStore.isAuthenticated.set(true);
		await flush();
		await push(notice('first'));

		expect(notify).toHaveBeenCalledTimes(2);
	});

	it('keeps a notice unread while it is quiet and announces it afterwards', async () => {
		const { store, list, notify, markRead, sessionStore, isQuiet, flush, push } = setup();

		sessionStore.isAuthenticated.set(true);
		isQuiet.set(true);
		await flush();
		await push(notice('first'));

		expect(store.unread()).toEqual([notice('first')]);
		expect(notify).not.toHaveBeenCalled();
		expect(markRead).not.toHaveBeenCalled();

		list.mockResolvedValueOnce([notice('first')]);
		isQuiet.set(false);
		await flush();

		expect(notify).toHaveBeenCalledTimes(1);
		expect(markRead).toHaveBeenCalledExactlyOnceWith('/read', { params: { uuids: ['first'] } });
	});

	it('does not announce afterwards what was read on another device', async () => {
		const { list, notify, sessionStore, isQuiet, flush, push } = setup();

		sessionStore.isAuthenticated.set(true);
		isQuiet.set(true);
		await flush();
		await push(notice('first'));
		list.mockResolvedValueOnce([notice('first', '2026-12-02T10:05:00.000Z')]);
		isQuiet.set(false);
		await flush();

		expect(notify).not.toHaveBeenCalled();
	});

	it('brings the new friend to a list that was already loaded', async () => {
		const { friendStore, sessionStore, flush, push } = setup();

		sessionStore.isAuthenticated.set(true);
		await flush();
		await push({ ...notice('first'), type: 'friend-request-accepted' });

		expect(friendStore.refresh).not.toHaveBeenCalled();

		friendStore.isLoaded.set(true);
		await push({ ...notice('second'), type: 'friend-request' });

		expect(friendStore.refresh).not.toHaveBeenCalled();

		await push({ ...notice('third'), type: 'friend-request-accepted' });

		expect(friendStore.refresh).toHaveBeenCalledTimes(1);
	});

	it('says how a game ended', async () => {
		const { notify, sessionStore, flush, push } = setup();

		sessionStore.isAuthenticated.set(true);
		await flush();
		await push(GAME_OVER);

		expect(notify.mock.calls[0]?.[0]).toEqual({
			key: I18n.common.GAME_OVER_RESIGNED_WON,
			params: { username: 'ada' },
		});
	});

	it('only marks as read the end of the game in front', async () => {
		const { notify, markRead, router, sessionStore, flush, push } = setup();

		router.url = '/play/game/game-1';
		sessionStore.isAuthenticated.set(true);
		await flush();
		await push(GAME_OVER);

		expect(notify).not.toHaveBeenCalled();
		expect(markRead).toHaveBeenCalledWith('/read', { params: { uuids: ['over'] } });
	});

	it.each([
		['puzzle-share-received', null, undefined],
		['game-invitation', null, '/play'],
		['game-invitation-accepted', 'game-1', '/play/game/game-1'],
		['game-invitation-accepted', null, undefined],
		['game-over', 'game-1', '/play/game/game-1'],
		['friend-request', null, '/profile/friends'],
		['friend-request-accepted', null, '/profile/users/ada'],
	] as const)('leads %s with game %s to %s', async (type, gameUuid, url) => {
		const { notify, router, sessionStore, flush, push } = setup();

		sessionStore.isAuthenticated.set(true);
		await flush();
		await push({ ...notice('first'), type, gameUuid });
		notify.mock.calls[0]?.[1]?.action?.callback();

		expect(router.navigateByUrl.mock.calls).toEqual(undefined === url ? [] : [[url]]);
	});
});
