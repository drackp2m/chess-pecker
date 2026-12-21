import { describe, expect, it } from 'vitest';

import { MatchSnapshot } from '@app/definition/match.type';
import { GameIdentity, gameOf, snapshotOfGame } from '@app/page/play/store/match-game';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

const CREATED = new Date('2026-12-01T10:00:00.000Z');

const UPDATED = new Date('2026-12-02T10:00:00.000Z');

const ENGINE: GameIdentity = {
	uuid: 'game-1',
	kind: 'engine',
	createdAt: CREATED,
	updatedAt: UPDATED,
};

const LOCAL: GameIdentity = { ...ENGINE, kind: 'local' };

const IMPORTED: GameIdentity = { ...ENGINE, kind: 'imported' };

function snapshot(over: Partial<MatchSnapshot> = {}): MatchSnapshot {
	return {
		uuid: 'game-1',
		startFen: INITIAL,
		record: ['e2e4', 'e7e5'],
		explorations: [],
		moves: ['e2e4', 'e7e5'],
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
			moves: ['e2e4', 'e7e5'],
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

	it('keeps neither the record nor the explorations of an imported game', () => {
		const game = gameOf(snapshot({ explorations: [{ at: 1, events: ['c7c5'] }] }), IMPORTED);

		expect(game).not.toHaveProperty('record');
		expect(game).not.toHaveProperty('explorations');
	});

	it('gives the win to white when black is mated', () => {
		const mated = snapshot({
			moves: ['e2e4', 'f7f6', 'd2d4', 'g7g5', 'd1h5'],
			status: 'checkmate',
		});

		expect(gameOf(mated, ENGINE)).toMatchObject({
			status: 'over',
			result: '1-0',
			termination: 'checkmate',
		});
	});

	it('gives the win to black when white is mated', () => {
		const mated = snapshot({ moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], status: 'checkmate' });

		expect(gameOf(mated, ENGINE)).toMatchObject({ result: '0-1' });
	});

	it('counts the moves from the side to move in the position it started from', () => {
		const mated = snapshot({ startFen: BLACK_TO_MOVE, moves: ['e7e5'], status: 'checkmate' });

		expect(gameOf(mated, ENGINE)).toMatchObject({ result: '0-1' });
	});

	it('gives the win to the machine when the player resigns, whoever was to move', () => {
		const resigned = snapshot({ playerColor: 'black', moves: ['e2e4'], status: 'resigned' });

		expect(gameOf(resigned, ENGINE)).toMatchObject({
			status: 'over',
			result: '1-0',
			termination: 'resignation',
		});
	});

	it('gives the win to the other side when the one to move resigns face to face', () => {
		const resigned = snapshot({ moves: ['e2e4'], status: 'resigned' });

		expect(gameOf(resigned, LOCAL)).toMatchObject({ result: '1-0', termination: 'resignation' });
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
		expect(snapshotOfGame(gameOf(snapshot(), ENGINE))).toEqual(snapshot());
	});

	it('gives back what was explored in it', () => {
		const explored = snapshot({ explorations: [{ at: 2, events: ['g1f3'] }] });

		expect(snapshotOfGame(gameOf(explored, ENGINE))).toEqual(explored);
	});

	it('reads a game stored with no record from its moves, with nothing explored', () => {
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
	] as const)('gives back a game that ended by %s as it ended', (status) => {
		expect(snapshotOfGame(gameOf(snapshot({ status }), LOCAL)).status).toBe(status);
	});
});
