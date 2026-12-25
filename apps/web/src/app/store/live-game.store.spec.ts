import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { LiveGame } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SessionStatus } from '@app/definition/session-status.type';
import { FriendGameRow } from '@app/repository/definition/friend-game-schema.interface';
import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { ApiSocketService } from '@app/service/api-socket.service';
import { LiveGameStore } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { GAME_CREATED, friendGameRow, liveGame, liveGameRow } from '@app/testing/game.harness';
import { fakeLiveSocket } from '@app/testing/live-socket.harness';
import { SaveFriendGamesUseCase } from '@app/use-case/save-friend-games.use-case';

const BY_DAYS = liveGame({ uuid: 'by-days', timeControl: '1/172800' });

const OVER = liveGame({ status: 'over', result: '1-0', termination: 'timeout' });

function setup(isAuthenticated = true, rows: readonly FriendGameRow[] = []) {
	const status = signal<SessionStatus>(isAuthenticated ? 'authenticated' : 'unknown');
	const socket = fakeLiveSocket();
	const list = vi.fn((): Promise<LiveGame[]> => Promise.resolve([]));
	const save = vi.fn((_games: readonly LiveGame[]) => Promise.resolve());

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { liveGame: list } } },
			{ provide: ApiSocketService, useValue: socket },
			{
				provide: FriendGameRepository,
				useValue: { list: () => Promise.resolve([...rows]) },
			},
			{ provide: SaveFriendGamesUseCase, useValue: { execute: save } },
			{ provide: SessionStore, useValue: { isAuthenticated: signal(isAuthenticated), status } },
		],
	});

	return { store: TestBed.inject(LiveGameStore), socket, list, save, status };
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

	it('shows the copies of the device, latest first, until the server answers', async () => {
		const older = liveGameRow({ uuid: 'older', updatedAt: GAME_CREATED });
		const latest = liveGameRow({ uuid: 'latest' });
		const { store, list } = setup(true, [older, friendGameRow(), latest]);

		list.mockReturnValue(new Promise<LiveGame[]>(() => undefined));

		await vi.waitFor(() => {
			expect(store.shown()).toEqual([latest, older]);
		});
		expect(store.games()).toEqual([]);

		list.mockResolvedValueOnce([BY_DAYS]);
		await store.refresh();

		expect(store.shown()).toEqual([BY_DAYS]);
	});

	it('only calls the copies outdated once it knows there is no answer', () => {
		const { store, status } = setup(false);

		expect(store.isOutdated()).toBe(false);

		status.set('unreachable');

		expect(store.isOutdated()).toBe(true);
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

	it('knows the games once a read is over, even if it failed', async () => {
		const { store, list } = setup();

		vi.spyOn(console, 'error').mockImplementation(() => undefined);

		expect(store.isLoaded()).toBe(false);

		list.mockRejectedValueOnce(new Error('offline'));
		await store.refresh();

		expect(store.isLoaded()).toBe(true);

		store.reset();

		expect(store.isLoaded()).toBe(false);
	});

	it('does not say it kept a finished game when it could not', async () => {
		const { store, socket, save } = setup();
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);

		save.mockRejectedValueOnce(new Error('the database is closed'));
		socket.push('live-game:changed', OVER);

		await vi.waitFor(() => {
			expect(logged).toHaveBeenCalled();
		});
		expect(store.savedCount()).toBe(0);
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

	it('keeps on the device every change, and says so of the games that end', async () => {
		const { store, socket, save } = setup();

		socket.push('live-game:changed', BY_DAYS);

		expect(save).toHaveBeenCalledExactlyOnceWith([BY_DAYS]);

		await Promise.resolve();

		expect(store.savedCount()).toBe(0);

		socket.push('live-game:changed', OVER);

		await vi.waitFor(() => {
			expect(store.savedCount()).toBe(1);
		});
		expect(save).toHaveBeenLastCalledWith([OVER]);
	});

	it('keeps what it reads, also the games that had run out of time by the time it asked', async () => {
		const { store, list, save } = setup();

		list.mockResolvedValueOnce([BY_DAYS, OVER]);
		await store.refresh();

		expect(store.games()).toEqual([BY_DAYS]);
		expect(save).toHaveBeenCalledExactlyOnceWith([BY_DAYS, OVER]);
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
