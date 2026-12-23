import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { LiveGame } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { ApiSocketService } from '@app/service/api-socket.service';
import { LiveGameStore } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { liveGame } from '@app/testing/game.harness';
import { fakeLiveSocket } from '@app/testing/live-socket.harness';

const BY_DAYS = liveGame({ uuid: 'by-days', timeControl: '1/172800' });

function setup(isAuthenticated = true) {
	const socket = fakeLiveSocket();
	const list = vi.fn((): Promise<LiveGame[]> => Promise.resolve([]));

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { liveGame: list } } },
			{ provide: ApiSocketService, useValue: socket },
			{ provide: SessionStore, useValue: { isAuthenticated: signal(isAuthenticated) } },
		],
	});

	return { store: TestBed.inject(LiveGameStore), socket, list };
}

describe('LiveGameStore', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('asks nothing while nobody is signed in', async () => {
		const { store, list } = setup(false);

		await store.refresh();

		expect(list).not.toHaveBeenCalled();
	});

	it('keeps the last list when a read fails', async () => {
		const { store, list } = setup();

		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		list.mockResolvedValueOnce([BY_DAYS]);
		await store.refresh();
		list.mockRejectedValueOnce(new Error('offline'));
		await store.refresh();

		expect(store.games()).toEqual([BY_DAYS]);
	});

	it('takes in the games that change and lets go of the ones that end', async () => {
		const { store, socket, list } = setup();
		const moved = { ...BY_DAYS, record: ['e2e4'] };

		list.mockResolvedValueOnce([BY_DAYS]);
		await store.refresh();
		socket.push('live-game:changed', moved);

		expect(store.games()).toEqual([moved]);

		socket.push('live-game:changed', { ...moved, status: 'over' });

		expect(store.isEmpty()).toBe(true);
	});

	it('asks again when a game changes in the middle of a read', async () => {
		const { store, socket, list } = setup();
		const reading = store.refresh();

		socket.push('live-game:changed', BY_DAYS);
		await reading;

		expect(list).toHaveBeenCalledTimes(2);
	});

	it('only counts as playing with a clock the games that have one', () => {
		const { store, socket } = setup();

		socket.push('live-game:changed', BY_DAYS);

		expect(store.isPlayingClock()).toBe(false);

		socket.push('live-game:changed', liveGame());

		expect(store.isPlayingClock()).toBe(true);
	});
});
