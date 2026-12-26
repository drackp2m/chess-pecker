import { ChessPgn, ChessRecord, PgnGame } from '@chesspecker/chess';
import { describe, expect, it } from 'vitest';

import { INITIAL_FEN } from '@app/testing/game.harness';
import { GameTimes, PgnClock, TimedGame } from '@app/util/pgn-clock';

const RECORD = ['e2e4', 'e7e5', 'g1f3'];

const TIMED: TimedGame = {
	startFen: INITIAL_FEN,
	record: RECORD,
	timeControl: '600+2',
	elapsedMs: [5_040, 11_000, 14_000],
};

function writtenOf(game: TimedGame) {
	const replay = ChessRecord.replay(game.startFen, game.record);

	return PgnClock.write(game, 'replay' === replay.kind ? replay.moves : []);
}

function timesOf(headers: string, comments: readonly string[]): GameTimes {
	const [first = '', second = '', third = ''] = comments.map((comment) => `{${comment}}`);
	const pgn = `${headers}\n1. e4 ${first} 1... e5 ${second} 2. Nf3 ${third} *`;

	return PgnClock.read(ChessPgn.read(pgn)[0] as PgnGame, RECORD);
}

describe('PgnClock.headersOf', () => {
	it('says nothing of a game without a time control', () => {
		expect(PgnClock.headersOf(undefined)).toEqual({});
	});

	it('writes the delay apart, because the standard has no place for it', () => {
		expect(PgnClock.headersOf('600+2')).toEqual({ TimeControl: '600+2' });
		expect(PgnClock.headersOf('600~5')).toEqual({ TimeControl: '600', TimeDelay: '5' });
	});
});

describe('PgnClock.controlOf', () => {
	it('does not know what is not a time control of ours', () => {
		for (const value of ['?', '-', '40/7200:3600', '600~5']) {
			expect(PgnClock.controlOf({ TimeControl: value })).toBeUndefined();
		}

		expect(PgnClock.controlOf({})).toBeUndefined();
	});

	it('reads an increment of zero as none', () => {
		expect(PgnClock.controlOf({ TimeControl: '600+0' })).toBe('600');
	});

	it('adds the delay, unless it is not valid or there is an increment', () => {
		expect(PgnClock.controlOf({ TimeControl: '600', TimeDelay: '5' })).toBe('600~5');
		expect(PgnClock.controlOf({ TimeControl: '600', TimeDelay: 'x' })).toBe('600');
		expect(PgnClock.controlOf({ TimeControl: '600+2', TimeDelay: '5' })).toBe('600+2');
	});
});

describe('PgnClock.write', () => {
	it('has no times for the moves whose time is not known', () => {
		expect(writtenOf({ ...TIMED, elapsedMs: [5_000] }).slice(1)).toEqual([{}, {}]);
	});

	it('gives what is left and what each move took, to the tenth', () => {
		expect(writtenOf(TIMED)).toEqual([
			{ clockMs: 597_000, tookMs: 5_000 },
			{ clockMs: 596_000, tookMs: 6_000 },
			{ clockMs: 596_000, tookMs: 3_000 },
		]);
	});

	it('gives only what each move took in a game by days', () => {
		expect(writtenOf({ ...TIMED, timeControl: '1/172800' })[0]).toEqual({ tookMs: 5_000 });
	});

	it('follows the line that is left after an undone move', () => {
		const record = ['e2e4', 'e7e5', -1, 'c7c5'];
		const times = writtenOf({ ...TIMED, record, elapsedMs: [5_000, 8_000, 9_000, 12_000] });

		expect(times).toHaveLength(2);
		expect(times[1]?.tookMs).toBe(4_000);
	});
});

describe('PgnClock.read', () => {
	it('has no times when a move lacks its own', () => {
		expect(timesOf('[TimeControl "600"]', ['[%clk 0:09:58]', '', '[%clk 0:09:50]'])).toEqual({});
	});

	it('cannot take the times from the clocks without a time control', () => {
		const comments = ['[%clk 0:09:58]', '[%clk 0:09:55]', '[%clk 0:09:50]'];

		expect(timesOf('[TimeControl "-"]', comments)).toEqual({});
	});

	it('refuses times that make no sense', () => {
		const comments = [`[%emt ${'9'.repeat(30)}]`, '[%emt 1]', '[%emt 1]'];

		expect(timesOf('[TimeControl "600"]', comments)).toEqual({});
	});

	it('takes the times from the clocks when that is all there is', () => {
		const comments = ['[%clk 0:09:57]', '[%clk 0:09:56]', '[%clk 0:09:56]'];

		expect(timesOf('[TimeControl "600+2"]', comments)).toEqual({
			timeControl: '600+2',
			elapsedMs: [5_000, 11_000, 14_000],
		});
	});

	it('counts the delay in what a move took, which the clock does not tell', () => {
		const comments = ['[%clk 0:09:58]', '[%clk 0:10:00]', '[%clk 0:09:57]'];

		expect(timesOf('[TimeControl "600"]\n[TimeDelay "5"]', comments)).toEqual({
			timeControl: '600~5',
			elapsedMs: [7_000, 7_000, 13_000],
		});
	});

	it('takes the time of a move by days from what was left to play it', () => {
		const comments = ['[%clk 47:00:00]', '[%clk 48:00:00]', '[%clk 46:00:00]'];

		expect(timesOf('[TimeControl "1/172800"]', comments)).toEqual({
			timeControl: '1/172800',
			elapsedMs: [3_600_000, 3_600_000, 10_800_000],
		});
	});

	it('keeps what each move took, without clocks, when they do not match those of the file', () => {
		const comments = [
			'[%clk 0:09:55] [%emt 0:00:05]',
			'[%clk 0:09:30] [%emt 0:00:03]',
			'[%clk 0:09:50] [%emt 0:00:05]',
		];

		expect(timesOf('[TimeControl "600"]', comments)).toEqual({
			elapsedMs: [5_000, 8_000, 13_000],
		});
	});

	it('has no clocks either when somebody would have run out of time', () => {
		const comments = ['[%emt 0:11:00]', '[%emt 0:00:03]', '[%emt 0:00:05]'];

		expect(timesOf('[TimeControl "600"]', comments)).not.toHaveProperty('timeControl');
	});
});
