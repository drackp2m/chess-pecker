import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { LiveGame, PresenceState } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AppNotification } from '@app/definition/service/notification.interface';
import { I18n } from '@app/i18n';
import { LiveGameNewsService } from '@app/service/live-game-news.service';
import { NotificationService } from '@app/service/notification.service';
import { QuietGameService } from '@app/service/quiet-game.service';
import { LiveGameStore } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { SERVER_GAME, liveGame } from '@app/testing/game.harness';

function gameOfAda(over: Partial<LiveGame> = {}, state: PresenceState = 'away'): LiveGame {
	const game = liveGame(over);

	return { ...game, presence: { ...game.presence, white: { state, claimAtMs: null } } };
}

const MINE = gameOfAda({ record: ['e2e4'] });

const ANSWERED = gameOfAda({ record: ['e2e4', 'e7e5'] });

const BY_DAYS = { uuid: 'by-days', timeControl: '1/172800' };

const MINE_BY_DAYS = { ...MINE, ...BY_DAYS };

const ANSWERED_BY_DAYS = { ...ANSWERED, ...BY_DAYS };

function setup() {
	const games = signal<readonly LiveGame[]>([]);
	const router = { url: '/puzzle', navigateByUrl: vi.fn(() => Promise.resolve(true)) };
	const dismiss = vi.fn();
	const isQuiet = signal(false);
	let count = 0;
	const notify = vi.fn(
		(_message: unknown, _options?: Partial<AppNotification>) => `toast-${String(++count)}`,
	);

	TestBed.configureTestingModule({
		providers: [
			{ provide: LiveGameStore, useValue: { games } },
			{ provide: NotificationService, useValue: { notify, dismiss } },
			{ provide: QuietGameService, useValue: { isQuiet } },
			{ provide: SessionStore, useValue: { user: signal({ uuid: 'uuid-ada' }) } },
			{ provide: Router, useValue: router },
		],
	});
	TestBed.inject(LiveGameNewsService);

	const show = (...next: LiveGame[]): void => {
		games.set(next);
		TestBed.tick();
	};

	const setQuiet = (value: boolean): void => {
		isQuiet.set(value);
		TestBed.tick();
	};

	return { show, setQuiet, notify, dismiss, router };
}

describe('LiveGameNewsService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('says nothing about the games it finds when it starts', () => {
		const { show, notify } = setup();

		show(ANSWERED);

		expect(notify).not.toHaveBeenCalled();
	});

	it('says nothing while the game is open, here or on another device', () => {
		const { show, notify, router } = setup();

		show(MINE);
		show(gameOfAda({ record: ['e2e4', 'e7e5'] }, 'here'));

		expect(notify).not.toHaveBeenCalled();

		router.url = `/play/game/${SERVER_GAME}`;
		show(MINE);
		show(ANSWERED);

		expect(notify).not.toHaveBeenCalled();
	});

	it('says what the rival played and leads to the game', () => {
		const { show, notify, router } = setup();

		show(MINE);
		show(ANSWERED);

		expect(notify).toHaveBeenCalledExactlyOnceWith(
			{ key: I18n.common.GAME_NEWS_MOVED, params: { username: 'bob', san: 'e5' } },
			expect.objectContaining({
				action: expect.objectContaining({ label: { key: I18n.common.GAME_NEWS_PLAY } }) as unknown,
			}),
		);

		notify.mock.calls[0]?.[1]?.action?.callback();

		expect(router.navigateByUrl).toHaveBeenCalledWith(`/play/game/${SERVER_GAME}`);
	});

	it('keeps the notice when the rival only comes or goes', () => {
		const { show, notify, dismiss } = setup();

		show(MINE);
		show(ANSWERED);
		show({
			...ANSWERED,
			presence: { ...ANSWERED.presence, black: { state: 'offline', claimAtMs: null } },
		});

		expect(notify).toHaveBeenCalledTimes(1);
		expect(dismiss).not.toHaveBeenCalled();
	});

	it('leaves a single notice for each game', () => {
		const { show, notify, dismiss } = setup();
		const other = { ...MINE, uuid: 'other-game' };

		show(MINE, other);
		show(ANSWERED, { ...ANSWERED, uuid: 'other-game' });

		expect(notify).toHaveBeenCalledTimes(2);
		expect(dismiss).not.toHaveBeenCalled();

		show(gameOfAda({ record: ['e2e4', 'e7e5', -1] }), { ...ANSWERED, uuid: 'other-game' });

		expect(notify).toHaveBeenCalledTimes(3);
		expect(dismiss).toHaveBeenCalledExactlyOnceWith('toast-1');
	});

	it('only lets the games by days be muted', () => {
		const { show, notify } = setup();

		show(MINE);
		show(ANSWERED);

		expect(notify.mock.calls[0]?.[1]?.isMutable).toBe(false);

		show(MINE_BY_DAYS);
		show(ANSWERED_BY_DAYS);

		expect(notify.mock.calls[1]?.[1]?.isMutable).toBe(true);
	});

	it('still tells what happens in the clock game while it is quiet', () => {
		const { show, setQuiet, notify } = setup();

		setQuiet(true);
		show(MINE);
		show(ANSWERED);

		expect(notify).toHaveBeenCalledTimes(1);
	});

	it('holds the last news of a game by days until it is no longer quiet', () => {
		const { show, setQuiet, notify } = setup();

		setQuiet(true);
		show(MINE_BY_DAYS);
		show(ANSWERED_BY_DAYS);

		expect(notify).not.toHaveBeenCalled();

		setQuiet(false);

		expect(notify).toHaveBeenCalledExactlyOnceWith(
			{ key: I18n.common.GAME_NEWS_MOVED, params: { username: 'bob', san: 'e5' } },
			expect.anything(),
		);
	});

	it.each([
		['was opened', [gameOfAda({ record: ['e2e4', 'e7e5'], ...BY_DAYS }, 'here')]],
		['ended', []],
	])('forgets the news it held when the game %s in the meantime', (_name, games) => {
		const { show, setQuiet, notify } = setup();

		setQuiet(true);
		show(MINE_BY_DAYS);
		show(ANSWERED_BY_DAYS);
		show(...games);
		setQuiet(false);

		expect(notify).not.toHaveBeenCalled();
	});

	it.each([
		['is opened', [gameOfAda({ record: ['e2e4', 'e7e5'] }, 'here')]],
		['is answered from another device', [gameOfAda({ record: ['e2e4', 'e7e5', 'g1f3'] })]],
		['is over', []],
	])('takes the notice away when the game %s', (_name, games) => {
		const { show, notify, dismiss } = setup();

		show(MINE);
		show(ANSWERED);
		show(...games);

		expect(notify).toHaveBeenCalledTimes(1);
		expect(dismiss).toHaveBeenCalledExactlyOnceWith('toast-1');
	});
});
