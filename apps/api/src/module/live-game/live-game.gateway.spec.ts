import type { LiveGameReply } from '@chesspecker/api-definitions';
import { Logger } from '@nestjs/common';
import { mock, mockReset } from 'vitest-mock-extended';

import { AppSocket } from '../socket/definition/socket-server.type';

import { LiveGameGateway } from './live-game.gateway';
import { OpenLiveGameUseCase } from './use-case/open-live-game.use-case';
import { PlayLiveMoveUseCase } from './use-case/play-live-move.use-case';
import { ResignLiveGameUseCase } from './use-case/resign-live-game.use-case';

type Handler = (payload: unknown, reply?: unknown) => void;

const GAME_UUID = '0b3e9d2c-5f1a-4c7e-9a8b-1d2e3f4a5b6c';

const REPLY: LiveGameReply = { kind: 'refused', reason: 'over' };

describe('LiveGameGateway', () => {
	const openLiveGame = mock<OpenLiveGameUseCase>();
	const playLiveMove = mock<PlayLiveMoveUseCase>();
	const resignLiveGame = mock<ResignLiveGameUseCase>();
	const gateway = new LiveGameGateway(openLiveGame, playLiveMove, resignLiveGame);

	async function send(event: string, payload: unknown): Promise<unknown> {
		const handlers = new Map<string, Handler>();
		const on = vi.fn((name: string, handler: Handler) => handlers.set(name, handler));

		gateway.handleConnection({
			data: { userUuid: 'ada', expiresAt: 0 },
			on,
		} as unknown as AppSocket);

		return new Promise((resolve) => {
			handlers.get(event)?.(payload, resolve);
		});
	}

	beforeEach(() => {
		mockReset(openLiveGame);
		mockReset(playLiveMove);
		mockReset(resignLiveGame);
	});

	it('refuses what is not a request', async () => {
		await expect(send('live-game:open', { uuid: 'nonsense' })).resolves.toEqual({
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

		await expect(send('live-game:open', { uuid: GAME_UUID })).resolves.toEqual({
			kind: 'refused',
			reason: 'failed',
		});
	});

	it('answers in the name of whoever owns the socket', async () => {
		const move = { uuid: GAME_UUID, known: 0, move: 'e2e4' };

		openLiveGame.execute.mockResolvedValue(REPLY);
		playLiveMove.execute.mockResolvedValue(REPLY);
		resignLiveGame.execute.mockResolvedValue(REPLY);

		await expect(send('live-game:open', { uuid: GAME_UUID })).resolves.toEqual(REPLY);
		await expect(send('live-game:move', move)).resolves.toEqual(REPLY);
		await expect(send('live-game:resign', { uuid: GAME_UUID })).resolves.toEqual(REPLY);
		expect(openLiveGame.execute).toHaveBeenCalledWith('ada', GAME_UUID);
		expect(playLiveMove.execute).toHaveBeenCalledWith('ada', move);
		expect(resignLiveGame.execute).toHaveBeenCalledWith('ada', GAME_UUID);
	});
});
