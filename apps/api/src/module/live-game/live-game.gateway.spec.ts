import type { LiveGameReply } from '@chesspecker/api-definitions';
import { Logger } from '@nestjs/common';
import { mock, mockReset } from 'vitest-mock-extended';

import { AppSocket } from '../socket/definition/socket-server.type';

import { LiveGameGateway } from './live-game.gateway';
import { AnnounceConnectionUseCase } from './use-case/announce-connection.use-case';
import { AnnounceDisconnectionUseCase } from './use-case/announce-disconnection.use-case';
import { AnswerDrawUseCase } from './use-case/answer-draw.use-case';
import { AnswerUndoUseCase } from './use-case/answer-undo.use-case';
import { AskUndoUseCase } from './use-case/ask-undo.use-case';
import { ClaimLiveGameUseCase } from './use-case/claim-live-game.use-case';
import { ExploreLiveGameUseCase } from './use-case/explore-live-game.use-case';
import { LeaveLiveGameUseCase } from './use-case/leave-live-game.use-case';
import { OfferDrawUseCase } from './use-case/offer-draw.use-case';
import { OpenLiveGameUseCase } from './use-case/open-live-game.use-case';
import { PlayLiveMoveUseCase } from './use-case/play-live-move.use-case';
import { ResignLiveGameUseCase } from './use-case/resign-live-game.use-case';

type Handler = (payload: unknown, reply?: unknown) => void;

const GAME_UUID = '0b3e9d2c-5f1a-4c7e-9a8b-1d2e3f4a5b6c';

const OPENING = { uuid: GAME_UUID, isWatching: true };

const REPLY: LiveGameReply = { kind: 'refused', reason: 'over' };

describe('LiveGameGateway', () => {
	const openLiveGame = mock<OpenLiveGameUseCase>();
	const playLiveMove = mock<PlayLiveMoveUseCase>();
	const exploreLiveGame = mock<ExploreLiveGameUseCase>();
	const resignLiveGame = mock<ResignLiveGameUseCase>();
	const claimLiveGame = mock<ClaimLiveGameUseCase>();
	const offerDraw = mock<OfferDrawUseCase>();
	const answerDraw = mock<AnswerDrawUseCase>();
	const askUndo = mock<AskUndoUseCase>();
	const answerUndo = mock<AnswerUndoUseCase>();
	const leaveLiveGame = mock<LeaveLiveGameUseCase>();
	const announceConnection = mock<AnnounceConnectionUseCase>();
	const announceDisconnection = mock<AnnounceDisconnectionUseCase>();
	const gateway = new LiveGameGateway(
		openLiveGame,
		playLiveMove,
		exploreLiveGame,
		resignLiveGame,
		claimLiveGame,
		offerDraw,
		answerDraw,
		askUndo,
		answerUndo,
		leaveLiveGame,
		announceConnection,
		announceDisconnection,
	);

	function connected() {
		const handlers = new Map<string, Handler>();
		const on = vi.fn((name: string, handler: Handler) => handlers.set(name, handler));
		const socket = {
			id: 'socket-1',
			data: { userUuid: 'ada', expiresAt: 0 },
			on,
		} as unknown as AppSocket;

		gateway.handleConnection(socket);

		return { handlers, socket };
	}

	async function send(event: string, payload: unknown): Promise<unknown> {
		const { handlers } = connected();

		return new Promise((resolve) => {
			handlers.get(event)?.(payload, resolve);
		});
	}

	beforeEach(() => {
		mockReset(openLiveGame);
		mockReset(playLiveMove);
		mockReset(resignLiveGame);
		mockReset(leaveLiveGame);
		mockReset(announceConnection);
		mockReset(announceDisconnection);
	});

	it('refuses what is not a request', async () => {
		await expect(send('live-game:open', { uuid: GAME_UUID })).resolves.toEqual({
			kind: 'refused',
			reason: 'invalid',
		});
		await expect(
			send('live-game:move', { uuid: GAME_UUID, known: -1, move: 'e2e4' }),
		).resolves.toEqual({ kind: 'refused', reason: 'invalid' });
		expect(openLiveGame.execute).not.toHaveBeenCalled();
		expect(playLiveMove.execute).not.toHaveBeenCalled();
	});

	it('says it failed instead of leaving the answer pending', async () => {
		vi.spyOn(Logger, 'error').mockImplementation(() => undefined);
		openLiveGame.execute.mockRejectedValue(new Error('database gone'));

		await expect(send('live-game:open', OPENING)).resolves.toEqual({
			kind: 'refused',
			reason: 'failed',
		});
	});

	it('answers in the name of whoever owns the socket', async () => {
		const move = { uuid: GAME_UUID, known: 0, move: 'e2e4' };

		openLiveGame.execute.mockResolvedValue(REPLY);
		playLiveMove.execute.mockResolvedValue(REPLY);
		resignLiveGame.execute.mockResolvedValue(REPLY);

		await expect(send('live-game:open', OPENING)).resolves.toEqual(REPLY);
		await expect(send('live-game:move', move)).resolves.toEqual(REPLY);
		await expect(send('live-game:resign', { uuid: GAME_UUID })).resolves.toEqual(REPLY);
		expect(openLiveGame.execute).toHaveBeenCalledWith(
			{ userUuid: 'ada', socketId: 'socket-1' },
			OPENING,
		);
		expect(playLiveMove.execute).toHaveBeenCalledWith('ada', move);
		expect(resignLiveGame.execute).toHaveBeenCalledWith('ada', GAME_UUID);
	});

	it('answers in the same way what each player explores', async () => {
		const explored = { uuid: GAME_UUID, index: 0, exploration: { at: 1, events: ['c7c5', -1] } };

		exploreLiveGame.execute.mockResolvedValue(REPLY);

		await expect(send('live-game:explore', { ...explored, index: -1 })).resolves.toEqual({
			kind: 'refused',
			reason: 'invalid',
		});
		await expect(send('live-game:explore', explored)).resolves.toEqual(REPLY);
		expect(exploreLiveGame.execute.mock.calls).toEqual([['ada', explored]]);
	});

	it('answers in the same way what ends a game', async () => {
		const answer = { uuid: GAME_UUID, isAccepted: true };

		claimLiveGame.execute.mockResolvedValue(REPLY);
		offerDraw.execute.mockResolvedValue(REPLY);
		answerDraw.execute.mockResolvedValue(REPLY);

		await expect(send('live-game:claim', { uuid: GAME_UUID })).resolves.toEqual(REPLY);
		await expect(send('live-game:offer-draw', { uuid: GAME_UUID })).resolves.toEqual(REPLY);
		await expect(send('live-game:answer-draw', answer)).resolves.toEqual(REPLY);
		expect(claimLiveGame.execute).toHaveBeenCalledWith('ada', GAME_UUID);
		expect(offerDraw.execute).toHaveBeenCalledWith('ada', GAME_UUID);
		expect(answerDraw.execute).toHaveBeenCalledWith('ada', answer);
	});

	it('answers in the same way what is asked and said about an undo', async () => {
		const asked = { uuid: GAME_UUID, known: 2, back: 2, move: 'd2d4' };
		const answered = { uuid: GAME_UUID, known: 3, isAccepted: true };

		askUndo.execute.mockResolvedValue(REPLY);
		answerUndo.execute.mockResolvedValue(REPLY);

		await expect(send('live-game:ask-undo', { ...asked, back: 0 })).resolves.toEqual({
			kind: 'refused',
			reason: 'invalid',
		});
		await expect(send('live-game:ask-undo', asked)).resolves.toEqual(REPLY);
		await expect(send('live-game:answer-undo', answered)).resolves.toEqual(REPLY);
		expect(askUndo.execute.mock.calls).toEqual([['ada', asked]]);
		expect(answerUndo.execute.mock.calls).toEqual([['ada', answered]]);
	});

	it('leaves a game without answering, and ignores what is not a request', () => {
		const { handlers } = connected();

		handlers.get('live-game:leave')?.({ uuid: 'nonsense' });

		expect(leaveLiveGame.execute).not.toHaveBeenCalled();

		handlers.get('live-game:leave')?.({ uuid: GAME_UUID });

		expect(leaveLiveGame.execute).toHaveBeenCalledWith('socket-1', GAME_UUID);
	});

	it('announces who connects and who disconnects', () => {
		const { socket } = connected();

		expect(announceConnection.execute).toHaveBeenCalledWith('ada');

		gateway.handleDisconnect(socket);

		expect(announceDisconnection.execute).toHaveBeenCalledWith('ada', 'socket-1');
	});
});
