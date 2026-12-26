import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { ApiSocketService } from '@app/service/api-socket.service';
import { SERVER_GAME, liveGame } from '@app/testing/game.harness';
import { fakeLiveSocket } from '@app/testing/live-socket.harness';
import { SendExplorationUseCase } from '@app/use-case/send-exploration.use-case';

const EXPLORATION = { at: 0, events: ['d2d4'] };

const OTHER = { at: 0, events: ['c2c4'] };

function configure() {
	const socket = fakeLiveSocket();

	TestBed.configureTestingModule({
		providers: [{ provide: ApiSocketService, useValue: socket }],
	});

	return { send: TestBed.inject(SendExplorationUseCase), socket };
}

describe('SendExplorationUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('moves to the next free place when its own is taken', async () => {
		const { send, socket } = configure();

		socket.request.mockResolvedValueOnce({
			kind: 'refused',
			reason: 'stale',
			game: liveGame({ explorations: [OTHER, OTHER] }),
		});
		socket.request.mockResolvedValueOnce({
			kind: 'done',
			game: liveGame({ explorations: [OTHER, OTHER, EXPLORATION] }),
		});

		await expect(
			send.execute(SERVER_GAME, { index: 1, exploration: EXPLORATION }, 1),
		).resolves.toEqual({ index: 2, count: 3 });
	});

	it('has no answer when the server fails', async () => {
		const { send } = configure();

		await expect(
			send.execute(SERVER_GAME, { exploration: EXPLORATION }, 0),
		).resolves.toBeUndefined();
	});

	it('takes for answered the one the server does not want', async () => {
		const { send, socket } = configure();

		socket.request.mockResolvedValue({ kind: 'refused', reason: 'not-found' });

		await expect(send.execute(SERVER_GAME, { exploration: EXPLORATION }, 4)).resolves.toEqual({
			index: 4,
			count: 4,
		});
	});

	it('goes after the ones there are, unless it already had a place', async () => {
		const { send, socket } = configure();

		socket.request.mockResolvedValue({ kind: 'done', game: liveGame() });
		await send.execute(SERVER_GAME, { exploration: EXPLORATION }, 3);
		await send.execute(SERVER_GAME, { index: 1, exploration: EXPLORATION }, 3);

		expect(socket.request.mock.calls).toEqual([
			['live-game:explore', { uuid: SERVER_GAME, index: 3, exploration: EXPLORATION }],
			['live-game:explore', { uuid: SERVER_GAME, index: 1, exploration: EXPLORATION }],
		]);
	});
});
