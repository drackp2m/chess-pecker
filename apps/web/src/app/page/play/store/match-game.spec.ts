import type { GameDetail } from '@chesspecker/api-definitions';
import { describe, expect, it } from 'vitest';

import { MatchSnapshot } from '@app/definition/match.type';
import {
	GameIdentity,
	gameOf,
	snapshotOfDetail,
	snapshotOfGame,
} from '@app/page/play/store/match-game';
import { DEFAULT_ELO } from '@app/page/play/store/match-state';
import { boardSeedOf } from '@app/util/board-seed';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

const CREATED = new Date('2026-12-01T10:00:00.000Z');

const UPDATED = new Date('2026-12-02T10:00:00.000Z');

const SEED = boardSeedOf(CREATED.getTime());

const ENGINE: GameIdentity = {
	uuid: 'game-1',
	kind: 'engine',
	createdAt: CREATED,
	updatedAt: UPDATED,
};

const LOCAL: GameIdentity = { ...ENGINE, kind: 'local' };

const IMPORTED: GameIdentity = { ...ENGINE, kind: 'imported' };

const DETAIL: GameDetail = {
	uuid: 'friend-game',
	createdAt: CREATED.toISOString(),
	kind: 'friend',
	white: { kind: 'anonymous' },
	black: { kind: 'anonymous' },
	startFen: BLACK_TO_MOVE,
	record: ['e7e5', 'g1f3', -1],
	status: 'playing',
	result: null,
	termination: null,
};

function snapshot(over: Partial<MatchSnapshot> = {}): MatchSnapshot {
	return {
		uuid: 'game-1',
		startFen: INITIAL,
		record: ['e2e4', 'e7e5'],
		explorations: [],
		playerColor: 'white',
		opponentModel: 'stockfish',
		stockfishElo: 1500,
		showAnalysis: undefined,
		orientation: 'black',
		status: 'playing',
		...over,
	};
}

describe('gameOf', () => {
	it('keeps a game being played with no result yet', () => {
		expect(gameOf(snapshot(), ENGINE)).toEqual({
			uuid: 'game-1',
			kind: 'engine',
			createdAt: CREATED,
			updatedAt: UPDATED,
			startFen: INITIAL,
			record: ['e2e4', 'e7e5'],
			explorations: [],
			status: 'playing',
			result: null,
			termination: null,
			playerColor: 'white',
			orientation: 'black',
			showAnalysis: undefined,
			opponentModel: 'stockfish',
			stockfishElo: 1500,
		});
	});

	it('keeps what was explored in a game played here', () => {
		const explorations = [{ at: 1, events: ['c7c5', -1, 'e7e6'] }];

		expect(gameOf(snapshot({ explorations }), LOCAL).explorations).toEqual(explorations);
	});

	it('keeps the record of an imported game and not what was explored in it', () => {
		const game = gameOf(snapshot({ explorations: [{ at: 1, events: ['c7c5'] }] }), IMPORTED);

		expect(game.record).toEqual(['e2e4', 'e7e5']);
		expect(game).not.toHaveProperty('explorations');
	});

	it('gives the win to white when black is mated', () => {
		const mated = snapshot({
			record: ['e2e4', 'f7f6', 'd2d4', 'g7g5', 'd1h5'],
			status: 'checkmate',
		});

		expect(gameOf(mated, ENGINE)).toMatchObject({
			status: 'over',
			result: '1-0',
			termination: 'checkmate',
		});
	});

	it('gives the win to black when white is mated', () => {
		const mated = snapshot({ record: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], status: 'checkmate' });

		expect(gameOf(mated, ENGINE)).toMatchObject({ result: '0-1' });
	});

	it('counts the moves from the side to move in the position it started from', () => {
		const mated = snapshot({ startFen: BLACK_TO_MOVE, record: ['e7e5'], status: 'checkmate' });

		expect(gameOf(mated, ENGINE)).toMatchObject({ result: '0-1' });
	});

	it('gives the win to the machine when the player resigns, whoever was to move', () => {
		const resigned = snapshot({ playerColor: 'black', record: ['e2e4'], status: 'resigned' });

		expect(gameOf(resigned, ENGINE)).toMatchObject({
			status: 'over',
			result: '1-0',
			termination: 'resignation',
		});
	});

	it('gives the win to the other side when the one to move resigns face to face', () => {
		const resigned = snapshot({ record: ['e2e4'], status: 'resigned' });

		expect(gameOf(resigned, LOCAL)).toMatchObject({ result: '1-0', termination: 'resignation' });
	});

	it('gives the win to the side that was waiting when the other runs out of time', () => {
		expect(gameOf(snapshot({ record: ['e2e4'], status: 'timeout' }), LOCAL)).toMatchObject({
			status: 'over',
			result: '1-0',
			termination: 'timeout',
		});
	});

	it.each([
		['stalemate', 'stalemate'],
		['insufficient-material', 'insufficient-material'],
		['fifty-move', 'fifty-move'],
		['threefold-repetition', 'threefold-repetition'],
		['agreed', 'agreement'],
	] as const)('splits a %s game as drawn, ended by %s', (status, termination) => {
		expect(gameOf(snapshot({ status }), ENGINE)).toMatchObject({
			status: 'over',
			result: '1/2-1/2',
			termination,
		});
	});
});

describe('snapshotOfGame', () => {
	it('gives back the snapshot a game being played was made from', () => {
		expect(snapshotOfGame(gameOf(snapshot(), ENGINE))).toEqual(snapshot({ boardSeed: SEED }));
	});

	it('gives back what was explored in it', () => {
		const explored = snapshot({ explorations: [{ at: 2, events: ['g1f3'] }] });

		expect(snapshotOfGame(gameOf(explored, ENGINE))).toEqual({ ...explored, boardSeed: SEED });
	});

	it('keeps the board of a game as it goes on', () => {
		const later = snapshot({ record: ['e2e4', 'e7e5', 'g1f3'] });

		expect(snapshotOfGame(gameOf(later, LOCAL)).boardSeed).toBe(SEED);
	});

	it('gives each game of one import a board of its own', () => {
		const other = snapshot({ record: ['d2d4', 'd7d5'] });

		expect(snapshotOfGame(gameOf(other, IMPORTED)).boardSeed).not.toBe(
			snapshotOfGame(gameOf(snapshot(), IMPORTED)).boardSeed,
		);
	});

	it('reads an imported game with nothing explored', () => {
		expect(snapshotOfGame(gameOf(snapshot(), IMPORTED))).toMatchObject({
			record: ['e2e4', 'e7e5'],
			explorations: [],
		});
	});

	it.each([
		'checkmate',
		'stalemate',
		'insufficient-material',
		'fifty-move',
		'threefold-repetition',
		'resigned',
		'agreed',
		'timeout',
		'abandoned',
	] as const)('gives back a game that ended by %s as it ended', (status) => {
		expect(snapshotOfGame(gameOf(snapshot({ status }), LOCAL)).status).toBe(status);
	});
});

describe('snapshotOfDetail', () => {
	it('opens a game of somebody else from the white side, with nothing explored', () => {
		expect(snapshotOfDetail(DETAIL)).toEqual({
			uuid: 'friend-game',
			startFen: BLACK_TO_MOVE,
			record: ['e7e5', 'g1f3', -1],
			explorations: [],
			playerColor: 'white',
			opponentModel: 'legacy',
			stockfishElo: DEFAULT_ELO,
			showAnalysis: undefined,
			orientation: 'white',
			status: 'playing',
			boardSeed: SEED,
		});
	});

	it('shows an imported game on the same board its owner sees', () => {
		const imported: GameDetail = { ...DETAIL, kind: 'imported', record: snapshot().record };

		expect(snapshotOfDetail(imported).boardSeed).toBe(
			snapshotOfGame(gameOf(snapshot(), IMPORTED)).boardSeed,
		);
	});

	it('opens a game of ours from our side', () => {
		expect(snapshotOfDetail(DETAIL, 'black')).toMatchObject({
			playerColor: 'black',
			orientation: 'black',
		});
	});

	it('keeps the engine it was played against', () => {
		const detail: GameDetail = {
			...DETAIL,
			kind: 'engine',
			opponentModel: 'stockfish',
			stockfishElo: 1500,
		};

		expect(snapshotOfDetail(detail)).toMatchObject({
			opponentModel: 'stockfish',
			stockfishElo: 1500,
		});
	});

	it.fails('opens as over a game that does not say how it ended', () => {
		const detail: GameDetail = { ...DETAIL, status: 'over', result: '1-0', termination: null };

		expect(snapshotOfDetail(detail).status).not.toBe('playing');
	});

	it.each([
		['checkmate', 'checkmate'],
		['stalemate', 'stalemate'],
		['insufficient-material', 'insufficient-material'],
		['fifty-move', 'fifty-move'],
		['threefold-repetition', 'threefold-repetition'],
		['resignation', 'resigned'],
		['agreement', 'agreed'],
		['timeout', 'timeout'],
		['abandonment', 'abandoned'],
	] as const)('opens a game over by %s as %s', (termination, status) => {
		const detail: GameDetail = { ...DETAIL, status: 'over', result: '1-0', termination };

		expect(snapshotOfDetail(detail).status).toBe(status);
	});
});
