import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { LiveGame } from '@chesspecker/api-definitions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { LostConnectionNoticeService } from '@app/page/play/service/lost-connection-notice.service';
import { ApiSocketService } from '@app/service/api-socket.service';
import { I18nService } from '@app/service/i18n.service';
import { NotificationService } from '@app/service/notification.service';
import { SessionStore } from '@app/store/session.store';
import { liveGame } from '@app/testing/game.harness';

function setup(timeControl = '600') {
	const isConnected = signal(true);
	const game = signal<LiveGame | undefined>(liveGame({ timeControl }));
	const isAuthenticated = signal(true);
	const reconnect = vi.fn();
	const retry = vi.fn(() => Promise.resolve());

	TestBed.configureTestingModule({
		providers: [
			LostConnectionNoticeService,
			NotificationService,
			{ provide: I18nService, useValue: { resolve: () => '' } },
			{ provide: FriendOpponent, useValue: { isConnected, game } },
			{ provide: ApiSocketService, useValue: { reconnect } },
			{ provide: SessionStore, useValue: { isAuthenticated, retry } },
		],
	});

	const { notifications } = TestBed.inject(NotificationService);

	TestBed.inject(LostConnectionNoticeService).watch(timeControl);
	TestBed.tick();

	const cut = (): void => {
		isConnected.set(false);
		TestBed.tick();
	};

	return { isConnected, game, isAuthenticated, reconnect, retry, notifications, cut };
}

describe('LostConnectionNoticeService', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	it('says nothing in a game by days', () => {
		const { notifications, cut } = setup('1/172800');

		cut();
		vi.advanceTimersByTime(60_000);

		expect(notifications()).toEqual([]);
	});

	it('says nothing of a cut that lasts a moment', () => {
		const { isConnected, notifications, cut } = setup();

		cut();
		vi.advanceTimersByTime(2_000);
		isConnected.set(true);
		TestBed.tick();
		vi.advanceTimersByTime(60_000);

		expect(notifications()).toEqual([]);
	});

	it('counts the time from the start of the cut, in one notice that stays', () => {
		const { notifications, cut } = setup();

		cut();
		vi.advanceTimersByTime(3_000);

		expect(notifications()).toMatchObject([
			{
				message: { key: I18n.match.LIVE_OFFLINE, params: { time: '0:03' } },
				duration: null,
				isMutable: false,
			},
		]);

		vi.advanceTimersByTime(62_000);

		expect(notifications()).toMatchObject([{ message: { params: { time: '1:05' } } }]);
	});

	it('closes when the connection is back, and starts over in the next cut', () => {
		const { isConnected, notifications, cut } = setup();

		cut();
		vi.advanceTimersByTime(10_000);
		isConnected.set(true);
		TestBed.tick();

		expect(notifications()).toMatchObject([{ leaving: true }]);

		cut();
		vi.advanceTimersByTime(3_000);

		expect(notifications().at(-1)).toMatchObject({
			leaving: false,
			message: { params: { time: '0:03' } },
		});
	});

	it('closes when the game is left', () => {
		const { notifications, cut } = setup();

		cut();
		vi.advanceTimersByTime(3_000);
		TestBed.resetTestingModule();

		expect(notifications()).toMatchObject([{ leaving: true }]);
	});

	it('retries at once without closing, and says so for a moment', () => {
		const { reconnect, retry, notifications, cut } = setup();

		cut();
		vi.advanceTimersByTime(3_000);
		notifications()[0]?.action?.callback();

		expect(reconnect).toHaveBeenCalledTimes(1);
		expect(retry).not.toHaveBeenCalled();
		expect(notifications()).toMatchObject([
			{
				action: { keepsOpen: true },
				message: { key: I18n.match.LIVE_OFFLINE_RETRYING },
				leaving: false,
			},
		]);

		vi.advanceTimersByTime(2_000);

		expect(notifications()).toMatchObject([{ message: { key: I18n.match.LIVE_OFFLINE } }]);
	});

	it('asks for the session first when it was lost too', () => {
		const { isAuthenticated, reconnect, retry, notifications, cut } = setup();

		cut();
		isAuthenticated.set(false);
		vi.advanceTimersByTime(3_000);
		notifications()[0]?.action?.callback();

		expect(retry).toHaveBeenCalledTimes(1);
		expect(reconnect).not.toHaveBeenCalled();
	});
});
