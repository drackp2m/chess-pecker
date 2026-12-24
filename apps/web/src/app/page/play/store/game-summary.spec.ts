import { describe, expect, it } from 'vitest';

import { I18n } from '@app/i18n';
import { isUnfinished, latestFirst, outcomeLabel } from '@app/page/play/store/game-summary';
import { GameOutcome, GameRow } from '@app/repository/definition/game-schema.interface';
import { friendGameRow } from '@app/testing/game.harness';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const PLAYING: GameOutcome = { status: 'playing', result: null, termination: null };

const WHITE_WINS: GameOutcome = { status: 'over', result: '1-0', termination: 'checkmate' };

const BLACK_WINS: GameOutcome = { status: 'over', result: '0-1', termination: 'resignation' };

const DRAWN: GameOutcome = { status: 'over', result: '1/2-1/2', termination: 'agreement' };

function game(uuid: string, outcome: GameOutcome, kind: GameRow['kind'] = 'engine'): GameRow {
	return {
		uuid,
		kind,
		createdAt: new Date('2026-12-01T10:00:00.000Z'),
		updatedAt: new Date('2026-12-01T10:00:00.000Z'),
		...outcome,
		startFen: INITIAL,
		record: [],
		playerColor: 'white',
		orientation: 'white',
		showAnalysis: undefined,
		opponentModel: 'legacy',
		stockfishElo: 1500,
	};
}

describe('latestFirst', () => {
	it('puts the game touched last at the top without reordering the input', () => {
		const older = { ...game('older', PLAYING), updatedAt: new Date('2026-12-01T09:00:00.000Z') };
		const newer = { ...game('newer', PLAYING), updatedAt: new Date('2026-12-02T09:00:00.000Z') };
		const games = [older, newer];

		expect(latestFirst(games).map(({ uuid }) => uuid)).toEqual(['newer', 'older']);
		expect(games.map(({ uuid }) => uuid)).toEqual(['older', 'newer']);
	});
});

describe('latestFirst, among games of the device and with friends', () => {
	it('mixes them by when each was touched last', () => {
		const own = game('own', WHITE_WINS);
		const friend = friendGameRow({ updatedAt: new Date('2026-12-02T10:00:00.000Z') });

		expect(latestFirst([own, friend])).toEqual([friend, own]);
	});
});

describe('latestFirst, among games imported at once', () => {
	it('puts the one played last at the top', () => {
		const games = ['2019.05.01', '2021.05.01', '2020.05.01'].map((date) => ({
			...game(date, WHITE_WINS, 'imported'),
			headers: { Date: date },
		}));

		expect(latestFirst(games).map(({ uuid }) => uuid)).toEqual([
			'2021.05.01',
			'2020.05.01',
			'2019.05.01',
		]);
	});
});

describe('isUnfinished', () => {
	it('never takes an imported game for one to go on with', () => {
		expect(isUnfinished(game('a', PLAYING, 'imported'))).toBe(false);
	});

	it('takes the games being played here', () => {
		expect(isUnfinished(game('a', PLAYING))).toBe(true);
		expect(isUnfinished(game('a', WHITE_WINS))).toBe(false);
	});
});

describe('outcomeLabel', () => {
	it('says an imported game has no result instead of calling it ongoing', () => {
		expect(outcomeLabel(game('a', PLAYING, 'imported'))).toEqual({
			key: I18n.match.RESULT_UNKNOWN,
		});
	});

	it('names the winning side of an imported game, where nobody is the player', () => {
		expect(outcomeLabel(game('a', WHITE_WINS, 'imported'))).toEqual({
			key: I18n.match.LOCAL_WINNER,
			params: { side: 'white' },
		});
	});

	it('marks a game still being played', () => {
		expect(outcomeLabel(game('a', PLAYING))).toEqual({ key: I18n.match.ONGOING });
	});

	it('calls a draw a draw, against the machine or face to face', () => {
		expect(outcomeLabel(game('a', DRAWN))).toEqual({ key: I18n.match.RESULT_DRAWN });
		expect(outcomeLabel(game('a', DRAWN, 'local'))).toEqual({ key: I18n.match.RESULT_DRAWN });
	});

	it('tells the player whether they won or lost against the machine', () => {
		expect(outcomeLabel(game('a', WHITE_WINS))).toEqual({ key: I18n.match.RESULT_WON });
		expect(outcomeLabel(game('a', BLACK_WINS))).toEqual({ key: I18n.match.RESULT_LOST });
	});

	it('tells the player whether they won or lost against a friend', () => {
		expect(outcomeLabel(friendGameRow())).toEqual({ key: I18n.match.RESULT_WON });
		expect(outcomeLabel(friendGameRow({ playerColor: 'black' }))).toEqual({
			key: I18n.match.RESULT_LOST,
		});
	});

	it('names the winning side of a face-to-face game', () => {
		expect(outcomeLabel(game('a', BLACK_WINS, 'local'))).toEqual({
			key: I18n.match.LOCAL_WINNER,
			params: { side: 'black' },
		});
	});
});
