import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	FriendGameRow,
	OngoingFriendGameRow,
	UnansweredPlay,
} from '@app/repository/definition/friend-game-schema.interface';
import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { ApiSocketService } from '@app/service/api-socket.service';
import { UnansweredPlayStore } from '@app/store/unanswered-play.store';
import { GAME_UPDATED, SERVER_GAME, friendGameRow, liveGameRow } from '@app/testing/game.harness';
import { fakeLiveSocket } from '@app/testing/live-socket.harness';
import { KeepUnansweredPlayUseCase } from '@app/use-case/keep-unanswered-play.use-case';
import { SendUnansweredPlayUseCase } from '@app/use-case/send-unanswered-play.use-case';

const MOVE = { known: 0, move: 'e2e4', playedAt: GAME_UPDATED };

const NOTHING: UnansweredPlay = { move: null, explorations: [] };

const WAITING = liveGameRow({ unanswered: { move: MOVE, explorations: [] } });

async function flush(): Promise<void> {
	TestBed.tick();
	await new Promise((resolve) => {
		setTimeout(resolve);
	});
}

function setup(rows: readonly FriendGameRow[], { isConnected = true, url = '/play' } = {}) {
	const socket = fakeLiveSocket();
	const keep = vi.fn((_uuid: string, _change: Partial<UnansweredPlay>) => Promise.resolve());
	const send = vi.fn((_row: OngoingFriendGameRow) => Promise.resolve(NOTHING));

	socket.isConnected.set(isConnected);
	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSocketService, useValue: socket },
			{ provide: FriendGameRepository, useValue: { list: () => Promise.resolve([...rows]) } },
			{ provide: Router, useValue: { url } },
			{ provide: KeepUnansweredPlayUseCase, useValue: { execute: keep } },
			{ provide: SendUnansweredPlayUseCase, useValue: { execute: send } },
		],
	});

	return { store: TestBed.inject(UnansweredPlayStore), socket, keep, send };
}

describe('UnansweredPlayStore', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('knows from the start the moves without an answer, and sends nothing offline', async () => {
		const { store, send } = setup([friendGameRow({ uuid: 'over' }), WAITING], {
			isConnected: false,
		});

		await flush();

		expect([...store.moves()]).toEqual([[SERVER_GAME, MOVE]]);
		expect(send).not.toHaveBeenCalled();
	});

	it('sends them once there is a connection, and keeps what is left', async () => {
		const { store, socket, keep, send } = setup([liveGameRow({ uuid: 'answered' }), WAITING], {
			isConnected: false,
		});

		await flush();
		socket.isConnected.set(true);
		await flush();

		expect(send.mock.calls).toEqual([[WAITING]]);
		expect(keep.mock.calls).toEqual([[SERVER_GAME, NOTHING]]);
		expect(store.moves().size).toBe(0);
	});

	it('leaves to the page of the game the one that is open', async () => {
		const { send } = setup([WAITING], { url: `/play/game/${SERVER_GAME}` });

		await flush();

		expect(send).not.toHaveBeenCalled();
	});

	it('stops when the connection is lost halfway', async () => {
		const { socket, send } = setup([WAITING, { ...WAITING, uuid: 'second' }]);

		send.mockImplementationOnce(() => {
			socket.isConnected.set(false);

			return Promise.resolve({ move: MOVE, explorations: [] });
		});
		await flush();

		expect(send).toHaveBeenCalledTimes(1);
	});

	it('knows of a move until it is answered, and nothing of what is only explored', async () => {
		const { store } = setup([]);

		await store.keep(SERVER_GAME, { move: MOVE });
		await store.keep(SERVER_GAME, { explorations: [] });

		expect(store.moves().get(SERVER_GAME)).toEqual(MOVE);

		await store.keep(SERVER_GAME, { move: null });

		expect(store.moves().size).toBe(0);
	});

	it('forgets them with the session', async () => {
		const { store } = setup([]);

		await store.keep(SERVER_GAME, { move: MOVE });
		store.reset();

		expect(store.moves().size).toBe(0);
	});
});
