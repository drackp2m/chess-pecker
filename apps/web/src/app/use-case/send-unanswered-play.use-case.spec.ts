import { TestBed } from '@angular/core/testing';
import type { LiveGameReply } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import {
	UnansweredExploration,
	UnansweredMove,
} from '@app/repository/definition/friend-game-schema.interface';
import { ApiSocketService } from '@app/service/api-socket.service';
import { NotificationService } from '@app/service/notification.service';
import { SERVER_GAME, liveGame, liveGameRow } from '@app/testing/game.harness';
import { fakeLiveSocket } from '@app/testing/live-socket.harness';
import { SendUnansweredPlayUseCase } from '@app/use-case/send-unanswered-play.use-case';

const FIRST: UnansweredExploration = { exploration: { at: 1, events: ['c7c5'] } };

const SECOND: UnansweredExploration = { exploration: { at: 1, events: ['e7e6'] } };

const PLAYED: LiveGameReply = { kind: 'done', game: liveGame({ record: ['e2e4'] }) };

function moveOf(agoMs: number): UnansweredMove {
	return { known: 0, move: 'e2e4', playedAt: new Date(Date.now() - agoMs) };
}

function configure() {
	const socket = fakeLiveSocket();
	const notify = vi.fn((_message: unknown) => 'notice');

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSocketService, useValue: socket },
			{ provide: NotificationService, useValue: { notify } },
		],
	});

	return { send: TestBed.inject(SendUnansweredPlayUseCase), socket, notify };
}

describe('SendUnansweredPlayUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('sends nothing of a game with everything answered', async () => {
		const { send, socket } = configure();

		await expect(send.execute(liveGameRow())).resolves.toEqual({ move: null, explorations: [] });
		expect(socket.request).not.toHaveBeenCalled();
	});

	it('leaves everything waiting when the move gets no answer', async () => {
		const { send, socket, notify } = configure();
		const unanswered = { move: moveOf(60_000), explorations: [FIRST] };

		socket.request.mockRejectedValue(new Error('timeout'));

		await expect(send.execute(liveGameRow({ unanswered }))).resolves.toEqual(unanswered);
		expect(socket.request).toHaveBeenCalledTimes(1);
		expect(notify).not.toHaveBeenCalled();
	});

	it('leaves everything waiting when the server fails', async () => {
		const { send, socket } = configure();
		const unanswered = { move: moveOf(60_000), explorations: [FIRST] };

		await expect(send.execute(liveGameRow({ unanswered }))).resolves.toEqual(unanswered);
		expect(socket.request).toHaveBeenCalledTimes(1);
	});

	it('says that the server did not take the move', async () => {
		const { send, socket, notify } = configure();
		const unanswered = { move: moveOf(0), explorations: [] };

		socket.request.mockResolvedValue({
			kind: 'refused',
			reason: 'stale',
			game: liveGame({ record: ['d2d4'] }),
		});

		await expect(send.execute(liveGameRow({ unanswered }))).resolves.toEqual({
			move: null,
			explorations: [],
		});
		expect(notify).toHaveBeenCalledWith({
			key: I18n.common.LIVE_MOVE_LOST,
			params: { username: 'bob' },
		});
	});

	it('says that a move of a while ago has arrived, also when it had the first time', async () => {
		const { send, socket, notify } = configure();
		const unanswered = { move: moveOf(60_000), explorations: [] };

		socket.request.mockResolvedValue({
			kind: 'refused',
			reason: 'stale',
			game: liveGame({ record: ['e2e4', 'e7e5'] }),
		});
		await send.execute(liveGameRow({ unanswered }));

		expect(notify).toHaveBeenCalledWith({
			key: I18n.common.LIVE_MOVE_DELIVERED,
			params: { username: 'bob' },
		});
	});

	it('sends the move first, without a word when it was just played', async () => {
		const { send, socket, notify } = configure();
		const unanswered = { move: moveOf(0), explorations: [FIRST] };

		socket.request.mockResolvedValue(PLAYED);

		await expect(send.execute(liveGameRow({ unanswered }))).resolves.toEqual({
			move: null,
			explorations: [],
		});
		expect(socket.request.mock.calls).toEqual([
			['live-game:move', { uuid: SERVER_GAME, known: 0, move: 'e2e4' }],
			['live-game:explore', { uuid: SERVER_GAME, index: 0, exploration: FIRST.exploration }],
		]);
		expect(notify).not.toHaveBeenCalled();
	});

	it('leaves waiting the explorations from the first one without an answer', async () => {
		const { send, socket } = configure();
		const unanswered = { move: null, explorations: [FIRST, SECOND] };

		socket.request.mockResolvedValueOnce(PLAYED);
		socket.request.mockRejectedValueOnce(new Error('timeout'));

		await expect(send.execute(liveGameRow({ unanswered }))).resolves.toEqual({
			move: null,
			explorations: [SECOND],
		});
	});
});
