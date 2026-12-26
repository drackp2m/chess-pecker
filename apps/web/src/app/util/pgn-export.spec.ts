import { ChessPgn, PgnEntry, PgnGame } from '@chesspecker/chess';
import { describe, expect, it } from 'vitest';

import { AFTER_E4_E5, INITIAL_FEN } from '@app/testing/game.harness';
import { PgnClock } from '@app/util/pgn-clock';
import { ExportedGame, PgnExport } from '@app/util/pgn-export';

const GAME: ExportedGame = {
	kind: 'engine',
	startFen: INITIAL_FEN,
	record: ['e2e4', 'e7e5', 'g1f3'],
	result: '1-0',
	playedAt: new Date(2026, 11, 3, 12),
	event: 'Casual',
	white: 'ada',
	black: 'Stockfish',
};

function readBack(pgn: string | undefined): PgnGame {
	const [entry]: (PgnEntry | undefined)[] = ChessPgn.read(pgn ?? '');

	if ('game' !== entry?.kind) {
		throw new Error(`expected a game, got ${JSON.stringify(entry)}`);
	}

	return entry;
}

function sans(game: PgnGame): string {
	return game.moves.map((move) => move.san).join(' ');
}

describe('PgnExport.game', () => {
	it('writes the line the record leaves, not what was taken back', () => {
		const game = readBack(PgnExport.game({ ...GAME, record: ['e2e4', 'e7e5', -1, 'c7c5'] }));

		expect(sans(game)).toBe('e4 c5');
	});

	it('writes the whole game when it was left on an earlier move', () => {
		const game = readBack(PgnExport.game({ ...GAME, record: ['e2e4', 'e7e5', -2] }));

		expect(sans(game)).toBe('e4 e5');
	});

	it('has no result while it is being played', () => {
		expect(readBack(PgnExport.game({ ...GAME, result: null })).result).toBe('*');
	});

	it('keeps the headers of an imported game, and fills in the names it lacks', () => {
		const headers = { Event: 'Open', Site: 'Reus', White: 'Ana', Date: '2019.05.01' };
		const game = readBack(
			PgnExport.game({ ...GAME, kind: 'imported', headers, white: 'x', black: 'Bea' }),
		);

		expect(game.headers).toMatchObject({ ...headers, Black: 'Bea', Result: '1-0' });
	});

	it('says who played, where and when', () => {
		expect(readBack(PgnExport.game(GAME)).headers).toMatchObject({
			Event: 'Casual',
			Site: 'Chess Pecker',
			Date: '2026.12.03',
			White: 'ada',
			Black: 'Stockfish',
			Result: '1-0',
		});
	});

	it('gives back the same times when the file is imported again', () => {
		const timed = { timeControl: '600~5', elapsedMs: [7_000, 9_500, 30_000] };
		const game = readBack(PgnExport.game({ ...GAME, kind: 'friend', ...timed }));

		expect(game.headers).toMatchObject({ TimeControl: '600', TimeDelay: '5' });
		expect(PgnClock.read(game, GAME.record)).toEqual(timed);
	});
});

describe('PgnExport.until', () => {
	it('gives up when the moves do not follow from there', () => {
		expect(PgnExport.until(GAME, { at: 1, moves: ['e2e4'] })).toBeUndefined();
	});

	it('stops at the position, without the result of the game', () => {
		const game = readBack(PgnExport.until(GAME, { at: 2, moves: [] }));

		expect(sans(game)).toBe('e4 e5');
		expect(game.result).toBe('*');
	});

	it('stops where the player had stepped back to', () => {
		const record = ['e2e4', 'e7e5', -1, 'c7c5'];

		expect(sans(readBack(PgnExport.until({ ...GAME, record }, { at: 3, moves: [] })))).toBe('e4');
	});

	it('goes on with the moves explored from there', () => {
		const game = readBack(PgnExport.until(GAME, { at: 1, moves: ['c7c5', 'g1f3'] }));

		expect(sans(game)).toBe('e4 c5 Nf3');
	});

	it('has times only for the moves that were played', () => {
		const timed = { ...GAME, timeControl: '1/86400', elapsedMs: [1_000, 3_000, 6_000] };
		const game = readBack(PgnExport.until(timed, { at: 1, moves: ['c7c5'] }));

		expect(game.times).toEqual([{ tookMs: 1_000 }, {}]);
	});
});

describe('PgnExport.position', () => {
	it('writes a game without moves that starts there', () => {
		const game = readBack(PgnExport.position(AFTER_E4_E5, 'Abierta'));

		expect(game.startFen).toBe(AFTER_E4_E5);
		expect(game.moves).toEqual([]);
		expect(game.headers).toMatchObject({ Event: 'Abierta', SetUp: '1', FEN: AFTER_E4_E5 });
	});
});
