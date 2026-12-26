import { describe, expect, it } from 'vitest';

import {
	GameBirth,
	GameSetup,
	gameOfSetup,
	isOverFen,
	setupAfter,
	startLinkOf,
} from '@app/page/play/store/game-setup';
import { DEFAULT_ELO } from '@app/page/play/store/match-state';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { StartPosition } from '@app/use-case/get-start-position.use-case';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const BLACK_TO_MOVE = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

const MATED = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';

const BORN: GameBirth = { uuid: 'game-1', at: new Date('2026-12-02T10:00:00.000Z') };

function setup(over: Partial<GameSetup> = {}): GameSetup {
	return {
		kind: 'engine',
		opponentModel: 'stockfish',
		stockfishElo: 1500,
		showAnalysis: true,
		playerColor: 'black',
		fen: '',
		...over,
	};
}

function latest(stockfishElo = 1700): GameRow {
	return {
		uuid: 'game-0',
		kind: 'local',
		createdAt: BORN.at,
		updatedAt: BORN.at,
		startFen: INITIAL,
		record: ['e2e4'],
		status: 'playing',
		result: null,
		termination: null,
		playerColor: 'black',
		orientation: 'black',
		showAnalysis: false,
		opponentModel: 'stockfish',
		stockfishElo,
	};
}

describe('setupAfter', () => {
	it('starts from the usual defaults when there is no game yet', () => {
		expect(setupAfter(undefined)).toEqual({
			kind: 'engine',
			opponentModel: 'legacy',
			stockfishElo: DEFAULT_ELO,
			showAnalysis: undefined,
			playerColor: 'white',
			fen: '',
		});
	});

	it('takes the opponent, the Elo and the analysis from the last game, but not its side', () => {
		expect(setupAfter(latest())).toEqual({
			kind: 'local',
			opponentModel: 'stockfish',
			stockfishElo: 1700,
			showAnalysis: false,
			playerColor: 'white',
			fen: '',
		});
	});

	it('falls back to the default Elo when the stored one is not a level', () => {
		expect(setupAfter(latest(1234)).stockfishElo).toBe(DEFAULT_ELO);
	});
});

describe('isOverFen', () => {
	it('tells a finished position from one to play from, and from an empty field', () => {
		expect(isOverFen(MATED)).toBe(true);
		expect(isOverFen(BLACK_TO_MOVE)).toBe(false);
		expect(isOverFen(' ')).toBe(false);
	});
});

describe('gameOfSetup', () => {
	it('refuses a position it cannot read', () => {
		expect(gameOfSetup(setup({ fen: 'not a fen' }), BORN)).toBeUndefined();
	});

	it('begins a game against the machine from the usual position', () => {
		expect(gameOfSetup(setup(), BORN)).toEqual({
			uuid: 'game-1',
			kind: 'engine',
			createdAt: BORN.at,
			updatedAt: BORN.at,
			startFen: INITIAL,
			record: [],
			explorations: [],
			status: 'playing',
			result: null,
			termination: null,
			playerColor: 'black',
			orientation: 'black',
			showAnalysis: true,
			opponentModel: 'stockfish',
			stockfishElo: 1500,
		});
	});

	it('begins from the given position, whichever side is to move', () => {
		const game = gameOfSetup(setup({ fen: `  ${BLACK_TO_MOVE}  `, playerColor: 'white' }), BORN);

		expect(game?.startFen).toBe(BLACK_TO_MOVE);
		expect(game?.playerColor).toBe('white');
	});

	it('puts white at the bottom of a face-to-face game, whatever side was chosen', () => {
		const game = gameOfSetup(setup({ kind: 'local', playerColor: 'black' }), BORN);

		expect(game?.kind).toBe('local');
		expect(game?.playerColor).toBe('white');
		expect(game?.orientation).toBe('white');
	});

	it('is born over when the position is already decided', () => {
		const game = gameOfSetup(setup({ fen: MATED }), BORN);

		expect(game?.status).toBe('over');
		expect(game?.result).toBe('0-1');
		expect(game?.termination).toBe('checkmate');
	});
});

describe('startLinkOf', () => {
	const start: StartPosition = {
		uuid: 'position-1',
		fen: BLACK_TO_MOVE,
		title: undefined,
		isOnServer: true,
	};

	it('drops the saved position when the FEN is no longer its own', () => {
		expect(startLinkOf(start, '')).toBeUndefined();
		expect(startLinkOf(start, INITIAL)).toBeUndefined();
		expect(startLinkOf(undefined, BLACK_TO_MOVE)).toBeUndefined();
	});

	it('keeps it while the FEN is the same', () => {
		expect(startLinkOf(start, ` ${BLACK_TO_MOVE} `)).toBe(start);
	});

	it('stores the link in the game', () => {
		const birth = { ...BORN, startPositionUuid: 'position-1' };

		expect(gameOfSetup(setup({ fen: BLACK_TO_MOVE }), birth)).toMatchObject({
			startFen: BLACK_TO_MOVE,
			startPositionUuid: 'position-1',
		});
	});
});
