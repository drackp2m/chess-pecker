import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { LiveGame } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MUTED_GAME_KEY } from '@app/definition/quiet-game.constant';
import { Setting } from '@app/model/setting.model';
import { QuietGameService } from '@app/service/quiet-game.service';
import { LiveGameStore } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { SettingStore } from '@app/store/setting.store';
import { liveGame } from '@app/testing/game.harness';

const FIRST = liveGame({ uuid: 'first' });

const SECOND = liveGame({ uuid: 'second' });

function preference(payload: boolean): Setting {
	return new Setting({ type: 'AVOID_DISTRACTIONS', payload });
}

function setup() {
	const clockGame = signal<LiveGame | undefined>(undefined);
	const isLoaded = signal(true);
	const isAuthenticated = signal(true);
	const settings = {
		arrived: signal<readonly Setting[] | null>(null),
		settingEntities: signal<readonly Setting[]>([]),
		save: vi.fn<(item: Setting) => void>(),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: SettingStore, useValue: settings },
			{ provide: SessionStore, useValue: { isAuthenticated } },
			{
				provide: LiveGameStore,
				useValue: {
					clockGame,
					isLoaded,
					isPlayingClock: computed(() => undefined !== clockGame()),
				},
			},
		],
	});

	const service = TestBed.inject(QuietGameService);

	const arrive = (...arrived: Setting[]): void => {
		settings.arrived.set(arrived);
		TestBed.tick();
	};

	return { service, clockGame, isLoaded, isAuthenticated, settings, arrive };
}

describe('QuietGameService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
		sessionStorage.clear();
	});

	it('stays off until the account says otherwise', () => {
		const { service, clockGame, arrive } = setup();

		clockGame.set(FIRST);
		arrive();

		expect(service.isEnabled()).toBe(false);
		expect(service.isQuiet()).toBe(false);
	});

	it('is quiet with the setting on only while a clock game lasts', () => {
		const { service, clockGame, arrive } = setup();

		arrive(preference(true));

		expect(service.isQuiet()).toBe(false);

		clockGame.set(FIRST);

		expect(service.isQuiet()).toBe(true);

		clockGame.set(undefined);

		expect(service.isQuiet()).toBe(false);
	});

	it('waits with the setting on until it knows the games of the account', () => {
		const { service, isLoaded, isAuthenticated, arrive } = setup();

		isLoaded.set(false);
		arrive(preference(true));

		expect(service.isQuiet()).toBe(true);

		isAuthenticated.set(false);

		expect(service.isQuiet()).toBe(false);
	});

	it('stores the setting', () => {
		const { service, settings } = setup();

		service.updatePreference(true);

		expect(service.isEnabled()).toBe(true);
		expect(settings.save).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ type: 'AVOID_DISTRACTIONS', payload: true }),
		);
	});

	it('only offers to mute a clock game, and not with the setting on', () => {
		const { service, clockGame, arrive } = setup();

		expect(service.canMute()).toBe(false);

		clockGame.set(FIRST);

		expect(service.canMute()).toBe(true);

		arrive(preference(true));

		expect(service.canMute()).toBe(false);
	});

	it('mutes one game and leaves the setting and the next game alone', () => {
		const { service, clockGame, settings } = setup();

		clockGame.set(FIRST);
		service.muteGame(true);

		expect(service.isQuiet()).toBe(true);
		expect(service.isEnabled()).toBe(false);
		expect(settings.save).not.toHaveBeenCalled();

		clockGame.set(SECOND);

		expect(service.isQuiet()).toBe(false);
	});

	it('can take the mute back', () => {
		const { service, clockGame } = setup();

		clockGame.set(FIRST);
		service.muteGame(true);
		service.muteGame(false);

		expect(service.isQuiet()).toBe(false);
		expect(sessionStorage.getItem(MUTED_GAME_KEY)).toBeNull();
	});

	it('keeps the mute through a reload, also while it does not know the games yet', () => {
		const before = setup();

		before.clockGame.set(FIRST);
		before.service.muteGame(true);
		TestBed.resetTestingModule();

		const { service, clockGame, isLoaded } = setup();

		isLoaded.set(false);

		expect(service.isQuiet()).toBe(true);

		clockGame.set(FIRST);
		isLoaded.set(true);

		expect(service.isQuiet()).toBe(true);

		clockGame.set(undefined);

		expect(service.isQuiet()).toBe(false);
	});
});
