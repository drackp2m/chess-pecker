import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { LiveGame, PresenceState } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it } from 'vitest';

import { ApiSocketService } from '@app/service/api-socket.service';
import { LiveGameAlertService } from '@app/service/live-game-alert.service';
import { LiveGameStore } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { liveGame } from '@app/testing/game.harness';

function gameOfAda(over: Partial<LiveGame> = {}, state: PresenceState = 'away'): LiveGame {
	const game = liveGame(over);

	return { ...game, presence: { ...game.presence, white: { state, claimAtMs: null } } };
}

const BY_DAYS = { uuid: 'by-days', timeControl: '1/172800' };

const CLOCK = gameOfAda({ uuid: 'clock' });

const MY_TURN = gameOfAda(BY_DAYS);

const THEIR_TURN = gameOfAda({ ...BY_DAYS, record: ['e2e4'] });

function setup(...initial: LiveGame[]) {
	const games = signal<readonly LiveGame[]>(initial);
	const isConnected = signal(true);
	const lastSuccessfulNavigation = signal({});
	const router = { url: '/puzzle', lastSuccessfulNavigation };

	TestBed.configureTestingModule({
		providers: [
			{ provide: LiveGameStore, useValue: { games } },
			{ provide: ApiSocketService, useValue: { isConnected } },
			{ provide: SessionStore, useValue: { user: signal({ uuid: 'uuid-ada' }) } },
			{ provide: Router, useValue: router },
		],
	});

	const goTo = (url: string): void => {
		router.url = url;
		lastSuccessfulNavigation.set({});
	};

	return { service: TestBed.inject(LiveGameAlertService), games, isConnected, goTo };
}

describe('LiveGameAlertService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('is silent with no games, or with only the turn of the rival by days', () => {
		const { service, games } = setup();

		expect(service.alert()).toBeUndefined();

		games.set([THEIR_TURN]);

		expect(service.alert()).toBeUndefined();
	});

	it('tells that a game by days waits for a move', () => {
		expect(setup(MY_TURN).service.alert()).toBe('turn');
	});

	it('tells that a clock game goes on, whoever has to move, over any game by days', () => {
		expect(setup(MY_TURN, { ...CLOCK, record: ['e2e4'] }).service.alert()).toBe('clock');
	});

	it('follows the page: silent on the game, and back when it is left', () => {
		const { service, goTo } = setup(CLOCK);

		goTo('/play/game/clock');

		expect(service.alert()).toBeUndefined();

		goTo('/play');

		expect(service.alert()).toBe('clock');
	});

	it('still tells of a game by days while the clock game is on screen', () => {
		const { service, goTo } = setup(CLOCK, MY_TURN);

		goTo('/play/game/clock');

		expect(service.alert()).toBe('turn');
	});

	it('is silent about a game open on another device, unless the connection is lost', () => {
		const { service, isConnected } = setup(gameOfAda({ uuid: 'clock' }, 'here'));

		expect(service.alert()).toBeUndefined();

		isConnected.set(false);

		expect(service.alert()).toBe('clock');
	});
});
