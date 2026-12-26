import { TestBed } from '@angular/core/testing';
import type { LiveGame, LiveGameReply } from '@chesspecker/api-definitions';
import { ChessFen, ChessMove, ChessNotation } from '@chesspecker/chess';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { ApiSocketService } from '@app/service/api-socket.service';
import { NotificationService } from '@app/service/notification.service';
import { SERVER_GAME, liveGame } from '@app/testing/game.harness';
import { fakeLiveSocket } from '@app/testing/live-socket.harness';

const PLAYED = liveGame({ record: ['e2e4'], elapsedMs: [2_000], nowMs: 2_000 });

const OPENING = { uuid: SERVER_GAME, isWatching: true };

const MOVE = { uuid: SERVER_GAME, known: 0, move: 'e2e4' };

function done(game: LiveGame): LiveGameReply {
	return { kind: 'done', game };
}

function parsed(notation: string): ChessMove {
	const move = ChessNotation.parse(ChessFen.initial(), notation);

	if (undefined === move) {
		throw new Error(`${notation} is not legal at the start`);
	}

	return move;
}

function openingMove(): ChessMove {
	return parsed('e2e4');
}

function setup() {
	const socket = fakeLiveSocket();
	const notify = vi.fn((_message: unknown) => 'notice');

	TestBed.configureTestingModule({
		providers: [
			FriendOpponent,
			{ provide: ApiSocketService, useValue: socket },
			{ provide: NotificationService, useValue: { notify } },
		],
	});

	return { opponent: TestBed.inject(FriendOpponent), socket, notify };
}

async function flush(): Promise<void> {
	TestBed.tick();
	await vi.advanceTimersByTimeAsync(0);
	TestBed.tick();
}

async function watching(game: LiveGame = liveGame()) {
	const context = setup();

	context.socket.request.mockResolvedValueOnce(done(game));
	context.opponent.watch(SERVER_GAME);
	await flush();

	return context;
}

describe('FriendOpponent', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it('asks for the game when it opens and on every connection', async () => {
		const { opponent, socket } = await watching();

		expect(opponent.settled()?.uuid).toBe(SERVER_GAME);

		socket.isConnected.set(false);
		await flush();
		socket.isConnected.set(true);
		await flush();

		expect(socket.request.mock.calls).toEqual([
			['live-game:open', OPENING],
			['live-game:open', OPENING],
		]);
	});

	it('ignores other games and states older than the one it has', async () => {
		const { opponent, socket } = await watching(PLAYED);

		socket.push('live-game:changed', liveGame({ uuid: 'another', record: ['d2d4', 'd7d5'] }));
		socket.push('live-game:changed', liveGame());

		expect(opponent.game()).toEqual(PLAYED);
	});

	it('holds the game back until its own move is answered', async () => {
		const { opponent, socket, notify } = await watching();

		socket.request.mockResolvedValueOnce(done(PLAYED));
		opponent.played(openingMove(), 0);

		expect(opponent.settled()).toBeUndefined();

		await flush();

		expect(socket.request).toHaveBeenLastCalledWith('live-game:move', MOVE);
		expect(opponent.settled()).toEqual(PLAYED);
		expect(notify).not.toHaveBeenCalled();
	});

	it('hands the game back as it was when the move is refused', async () => {
		const { opponent, notify } = await watching();

		opponent.played(openingMove(), 0);
		await flush();

		expect(opponent.settled()?.record).toEqual([]);
		expect(notify).toHaveBeenCalledWith({ key: I18n.match.LIVE_MOVE_ERROR });
	});

	it('does not complain about a move that had arrived the first time', async () => {
		const { opponent, socket, notify } = await watching();

		socket.request.mockResolvedValueOnce({ kind: 'refused', reason: 'stale', game: PLAYED });
		opponent.played(openingMove(), 0);
		await flush();

		expect(opponent.settled()).toEqual(PLAYED);
		expect(notify).not.toHaveBeenCalled();
	});

	it('sends the move again once the connection is back', async () => {
		const { opponent, socket } = await watching();

		socket.isConnected.set(false);
		opponent.played(openingMove(), 0);
		await flush();

		expect(socket.request).toHaveBeenCalledTimes(1);

		socket.request.mockResolvedValueOnce(done(liveGame()));
		socket.request.mockResolvedValueOnce(done(PLAYED));
		socket.isConnected.set(true);
		await flush();

		expect(socket.request).toHaveBeenLastCalledWith('live-game:move', MOVE);
		expect(opponent.settled()).toEqual(PLAYED);
	});

	it('does not send again a move that the game already has', async () => {
		const { opponent, socket } = await watching();

		socket.isConnected.set(false);
		opponent.played(openingMove(), 0);
		await flush();
		socket.request.mockResolvedValueOnce(done(PLAYED));
		socket.isConnected.set(true);
		await flush();

		expect(socket.request).toHaveBeenLastCalledWith('live-game:open', OPENING);
		expect(opponent.settled()).toEqual(PLAYED);
	});

	it('says after a while that a move has no answer, until it has one', async () => {
		const { opponent, socket } = await watching();

		socket.request.mockReturnValueOnce(new Promise<LiveGameReply>(() => undefined));
		opponent.played(openingMove(), 0);

		expect(opponent.unansweredMove()).toEqual({
			known: 0,
			move: 'e2e4',
			playedAt: expect.any(Date) as unknown,
		});
		expect(opponent.isMoveUnanswered()).toBe(false);

		await vi.advanceTimersByTimeAsync(3_100);

		expect(opponent.isMoveUnanswered()).toBe(true);

		socket.push('live-game:changed', PLAYED);

		expect(opponent.unansweredMove()).toBeNull();
		expect(opponent.isMoveUnanswered()).toBe(false);
	});

	it('sends the move that was left without an answer the last time', async () => {
		const { opponent, socket, notify } = setup();
		const left = { known: 0, move: 'e2e4', playedAt: new Date() };

		socket.isConnected.set(false);
		opponent.watch(SERVER_GAME, left);
		await flush();

		expect(opponent.isMoveUnanswered()).toBe(true);
		expect(opponent.unansweredMove()).toEqual(left);

		socket.request.mockResolvedValueOnce(done(liveGame()));
		socket.request.mockResolvedValueOnce(done(PLAYED));
		socket.isConnected.set(true);
		await flush();

		expect(socket.request).toHaveBeenLastCalledWith('live-game:move', MOVE);
		expect(opponent.settled()).toEqual(PLAYED);
		expect(notify).not.toHaveBeenCalled();
	});

	it('says so once when the game went on with another move', async () => {
		const { opponent, socket, notify } = await watching();
		const other = liveGame({ record: ['d2d4'], elapsedMs: [1_000], nowMs: 1_000 });

		socket.isConnected.set(false);
		opponent.played(openingMove(), 0);
		await flush();
		socket.request.mockResolvedValueOnce(done(other));
		socket.isConnected.set(true);
		await flush();

		expect(opponent.settled()).toEqual(other);
		expect(notify.mock.calls).toEqual([[{ key: I18n.match.LIVE_MOVE_ERROR }]]);
	});

	it('runs the clock from what the server said, and hands it over with the move', async () => {
		const { opponent, socket } = await watching(liveGame({ nowMs: 1_000 }));

		await vi.advanceTimersByTimeAsync(4_000);

		expect(opponent.clock()).toMatchObject({ turn: 'white', white: 595_000, black: 600_000 });

		socket.request.mockReturnValueOnce(new Promise<LiveGameReply>(() => undefined));
		opponent.played(openingMove(), 0);
		await vi.advanceTimersByTimeAsync(1_000);

		expect(opponent.clock()).toMatchObject({ turn: 'black', white: 595_000, black: 599_000 });
	});

	it('asks once how the game is when a flag falls and nobody says so', async () => {
		const { socket } = await watching(liveGame({ nowMs: 599_000 }));
		const over = liveGame({ status: 'over', result: '0-1', termination: 'timeout' });

		socket.request.mockResolvedValue(done(over));
		await vi.advanceTimersByTimeAsync(5_000);

		expect(socket.request).toHaveBeenCalledTimes(2);
	});

	it('asks how the game is when the window of an undo ends and nobody says so', async () => {
		const waiting = liveGame({ record: ['e2e4', -1], elapsedMs: [1_000, 2_000], nowMs: 16_000 });
		const { socket } = await watching(waiting);

		socket.request.mockResolvedValue(done(waiting));
		await vi.advanceTimersByTimeAsync(3_000);

		expect(socket.request).toHaveBeenCalledTimes(2);
		expect(socket.request).toHaveBeenLastCalledWith('live-game:open', OPENING);
	});

	it('lets the own move be changed only while the game is settled and connected', async () => {
		const { opponent, socket } = await watching(PLAYED);

		expect(opponent.canUndo('white', 1)).toBe(true);
		expect(opponent.canUndo('black', 1)).toBe(false);

		socket.isConnected.set(false);

		expect(opponent.refusalOf('white', 1)).toBe('undo-unavailable');
	});

	it('asks for an undo once, however many times it is told to', async () => {
		const { opponent, socket, notify } = await watching(PLAYED);
		const undo = { known: 1, back: 1, move: parsed('d2d4') };
		const waiting = liveGame({
			record: ['e2e4', -1],
			elapsedMs: [2_000, 3_000],
			nowMs: 3_000,
			pendingUndo: 'd2d4',
		});

		socket.request.mockResolvedValueOnce(done(waiting));
		opponent.askUndo(undo);
		opponent.askUndo(undo);

		expect(opponent.isDealing()).toBe(true);

		await flush();

		expect(socket.request).toHaveBeenCalledTimes(2);
		expect(socket.request).toHaveBeenLastCalledWith('live-game:ask-undo', {
			uuid: SERVER_GAME,
			known: 1,
			back: 1,
			move: 'd2d4',
		});
		expect(opponent.settled()).toEqual(waiting);
		expect(opponent.isDealing()).toBe(false);
		expect(notify).not.toHaveBeenCalled();
	});

	it('says so when the answer to an undo does not arrive', async () => {
		const { opponent, socket, notify } = await watching(PLAYED);

		opponent.answerUndo(2, true);
		await flush();

		expect(socket.request).toHaveBeenLastCalledWith('live-game:answer-undo', {
			uuid: SERVER_GAME,
			known: 2,
			isAccepted: true,
		});
		expect(notify).toHaveBeenCalledWith({ key: I18n.match.LIVE_UNDO_ANSWER_ERROR });
	});

	it('says so when the resignation does not arrive', async () => {
		const { opponent, notify } = await watching();

		opponent.resign();
		await flush();

		expect(notify).toHaveBeenCalledWith({ key: I18n.match.LIVE_RESIGN_ERROR });
	});

	it('leaves the game when the page closes', async () => {
		const { socket } = await watching();

		TestBed.resetTestingModule();

		expect(socket.tell).toHaveBeenCalledWith('live-game:leave', { uuid: SERVER_GAME });
	});

	it('leaves the game while the page is hidden, and comes back with it', async () => {
		const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
		const { socket } = await watching();

		expect(socket.request).toHaveBeenLastCalledWith('live-game:open', {
			uuid: SERVER_GAME,
			isWatching: false,
		});

		document.dispatchEvent(new Event('visibilitychange'));

		expect(socket.tell).toHaveBeenCalledWith('live-game:leave', { uuid: SERVER_GAME });

		visibility.mockReturnValue('visible');
		document.dispatchEvent(new Event('visibilitychange'));
		await flush();

		expect(socket.request).toHaveBeenLastCalledWith('live-game:open', OPENING);
	});

	it('says what it could not do', async () => {
		const { opponent, notify } = await watching();

		opponent.claim();
		opponent.proposeDraw();
		opponent.answerDraw(true);
		await flush();

		expect(notify.mock.calls).toEqual([
			[{ key: I18n.match.LIVE_CLAIM_ERROR }],
			[{ key: I18n.match.LIVE_DRAW_OFFER_ERROR }],
			[{ key: I18n.match.LIVE_DRAW_ERROR }],
		]);
	});

	it('sends the answer to a draw', async () => {
		const { opponent, socket, notify } = await watching();
		const over = liveGame({ status: 'over', result: '1/2-1/2', termination: 'agreement' });

		socket.request.mockResolvedValueOnce(done(over));
		opponent.answerDraw(true);
		await flush();

		expect(socket.request).toHaveBeenLastCalledWith('live-game:answer-draw', {
			uuid: SERVER_GAME,
			isAccepted: true,
		});
		expect(opponent.settled()).toEqual(over);
		expect(notify).not.toHaveBeenCalled();
	});

	it('takes the end of the game from the answer to the resignation', async () => {
		const { opponent, socket, notify } = await watching();
		const over = liveGame({ status: 'over', result: '0-1', termination: 'resignation' });

		socket.request.mockResolvedValueOnce(done(over));
		opponent.resign();
		await flush();

		expect(opponent.settled()).toEqual(over);
		expect(notify).not.toHaveBeenCalled();
	});
});
