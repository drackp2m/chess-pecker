import { mock, mockReset } from 'vitest-mock-extended';

import { Game } from '../game/game.entity';
import { SocketGateway } from '../socket/socket.gateway';
import { User } from '../user/user.entity';

import { LiveGamePresenceService } from './live-game-presence.service';

const NOW = new Date('2026-12-24T10:00:00.000Z');

const NOT_CLAIMABLE = { claimAtMs: null };

describe('LiveGamePresenceService', () => {
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });
	const socketGateway = mock<SocketGateway>();

	let presence: LiveGamePresenceService;

	function liveGame(over: Partial<Game> = {}): Game {
		return new Game({
			uuid: 'game-1',
			kind: 'friend',
			owner: ada,
			white: ada,
			black: bob,
			startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
			timeControl: '600',
			record: [],
			elapsedMs: [],
			status: 'playing',
			createdAt: NOW,
			...over,
		});
	}

	beforeEach(() => {
		vi.useFakeTimers({ now: NOW });
		mockReset(socketGateway);
		presence = new LiveGamePresenceService(socketGateway);
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('tells whoever is in the game from whoever is elsewhere or offline', () => {
		socketGateway.isOnline.mockReturnValueOnce(true).mockReturnValueOnce(false);

		expect(presence.of(liveGame())).toMatchObject({
			white: { state: 'away' },
			black: { state: 'offline' },
		});

		presence.enter('game-1', 'socket-1', 'ada');

		expect(presence.of(liveGame()).white).toEqual({ state: 'here', claimAtMs: null });
		expect(presence.isHere('game-1', 'ada')).toBe(true);
		expect(presence.isHere('game-1', 'bob')).toBe(false);
		expect(presence.isHere('game-2', 'ada')).toBe(false);
	});

	it('keeps somebody in the game until their last tab leaves', () => {
		expect(presence.enter('game-1', 'socket-1', 'ada')).toBe(true);
		expect(presence.enter('game-1', 'socket-2', 'ada')).toBe(false);
		expect(presence.leave('game-1', 'socket-1')).toBe(false);
		expect(presence.leave('game-1', 'socket-2')).toBe(true);
		expect(presence.leave('game-1', 'socket-2')).toBe(false);
	});

	it('empties every game of a socket that is gone', () => {
		presence.enter('game-1', 'socket-1', 'ada');
		presence.enter('game-2', 'socket-1', 'ada');
		presence.enter('game-2', 'socket-2', 'ada');

		expect(presence.leaveAll('socket-1')).toEqual(['game-1']);
	});

	it('knows in which games somebody is being waited for', () => {
		presence.enter('game-1', 'socket-1', 'ada');
		presence.watch(liveGame());
		presence.watch(liveGame({ uuid: 'game-2' }));

		expect(presence.waitingFor('bob')).toEqual(['game-1']);
		expect(presence.waitingFor('ada')).toEqual([]);
	});

	it('counts the margin from the absence when it began in the own turn', () => {
		presence.enter('game-1', 'socket-1', 'bob');
		vi.advanceTimersByTime(5_000);
		presence.watch(liveGame());
		vi.advanceTimersByTime(5_000);
		presence.watch(liveGame());

		expect(presence.of(liveGame()).white.claimAtMs).toBe(65_000);
	});

	it('counts the margin from the turn when the absence began before', () => {
		presence.watch(liveGame());

		const game = liveGame({ record: ['e2e4'], elapsedMs: [20_000] });

		expect(presence.of(game).black.claimAtMs).toBe(80_000);
		expect(presence.of(game).white).toMatchObject(NOT_CLAIMABLE);
	});

	it('starts again from zero after coming back', () => {
		presence.watch(liveGame());
		vi.advanceTimersByTime(30_000);
		presence.enter('game-1', 'socket-1', 'ada');
		presence.leave('game-1', 'socket-1');
		presence.watch(liveGame());

		expect(presence.of(liveGame()).white.claimAtMs).toBe(90_000);
	});

	it('has no margin when each move has its own deadline', () => {
		const game = liveGame({ timeControl: '1/172800' });

		presence.watch(game);

		expect(presence.of(game).white).toMatchObject(NOT_CLAIMABLE);
	});

	it('forgets a game that is over', () => {
		presence.enter('game-1', 'socket-1', 'ada');
		presence.watch(liveGame({ status: 'over', result: '1-0', termination: 'resignation' }));

		expect(presence.leave('game-1', 'socket-1')).toBe(false);
	});
});
