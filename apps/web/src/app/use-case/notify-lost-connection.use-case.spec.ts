import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { LiveGame } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import { NotificationService } from '@app/service/notification.service';
import { QuietGameService } from '@app/service/quiet-game.service';
import { ConnectionStore } from '@app/store/connection.store';
import { LiveGameStore } from '@app/store/live-game.store';
import { liveGame } from '@app/testing/game.harness';
import { NotifyLostConnectionUseCase } from '@app/use-case/notify-lost-connection.use-case';

function setup() {
	const lostCount = signal(0);
	const isQuiet = signal(false);
	const clockGame = signal<LiveGame | undefined>(undefined);
	const router = { url: '/play' };
	const notify = vi.fn(() => 'toast');

	TestBed.configureTestingModule({
		providers: [
			{ provide: ConnectionStore, useValue: { lostCount } },
			{ provide: QuietGameService, useValue: { isQuiet } },
			{ provide: NotificationService, useValue: { notify } },
			{ provide: LiveGameStore, useValue: { clockGame } },
			{ provide: Router, useValue: router },
		],
	});
	TestBed.inject(NotifyLostConnectionUseCase);
	TestBed.tick();

	return { lostCount, isQuiet, clockGame, router, notify };
}

describe('NotifyLostConnectionUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('says nothing until the connection is lost', () => {
		const { notify } = setup();

		expect(notify).not.toHaveBeenCalled();
	});

	it('says nothing while it is quiet, nor afterwards', () => {
		const { lostCount, isQuiet, notify } = setup();

		isQuiet.set(true);
		lostCount.set(1);
		TestBed.tick();
		isQuiet.set(false);
		TestBed.tick();

		expect(notify).not.toHaveBeenCalled();
	});

	it('leaves it to the game with a clock while it is open', () => {
		const { lostCount, clockGame, router, notify } = setup();
		const game = liveGame();

		clockGame.set(game);
		router.url = `/play/game/${game.uuid}`;
		lostCount.set(1);
		TestBed.tick();

		expect(notify).not.toHaveBeenCalled();

		router.url = '/training';
		lostCount.set(2);
		TestBed.tick();

		expect(notify).toHaveBeenCalledTimes(1);
	});

	it('says it each time the connection is lost', () => {
		const { lostCount, notify } = setup();

		lostCount.set(1);
		TestBed.tick();
		lostCount.set(2);
		TestBed.tick();

		expect(notify).toHaveBeenCalledTimes(2);
		expect(notify).toHaveBeenCalledWith(
			{ key: I18n.common.NO_CONNECTION_DETAIL },
			{ isMutable: true },
		);
	});
});
