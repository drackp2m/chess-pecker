import type { GameDetail } from '@chesspecker/api-definitions';
import { describe, expect, it } from 'vitest';

import { I18n } from '@app/i18n';
import {
	LiveStanding,
	endingHeadline,
	friendSeatOf,
	liveHeadline,
	seatOf,
} from '@app/page/play/store/live-match';
import { gameDetail, gameRow } from '@app/testing/game.harness';
import { SeenGame } from '@app/use-case/open-game.use-case';

const BOB = { uuid: 'uuid-bob', username: 'bob', avatar: null };

function opened(over: Partial<GameDetail> = {}): SeenGame {
	return {
		kind: 'seen',
		game: gameDetail({ kind: 'friend', black: { kind: 'user', user: BOB }, ...over }),
	};
}

function standing(over: Partial<LiveStanding> = {}): LiveStanding {
	return {
		status: 'playing',
		result: null,
		isMyTurn: true,
		isConnected: true,
		isDrawDeclined: false,
		undo: undefined,
		...over,
	};
}

describe('friendSeatOf', () => {
	it('has no seat in a game of others', () => {
		expect(friendSeatOf(opened({ status: 'over' }), 'uuid-carol')).toBeUndefined();
	});

	it('knows the rival once the game is over', () => {
		expect(friendSeatOf(opened({ status: 'over' }), 'uuid-ada')).toMatchObject({
			rival: { username: 'bob' },
		});
	});
});

describe('seatOf', () => {
	it('has no seat in a game of the device, over, or of others', () => {
		expect(seatOf({ kind: 'own', game: gameRow() }, 'uuid-ada')).toBeUndefined();
		expect(seatOf(opened({ status: 'over' }), 'uuid-ada')).toBeUndefined();
		expect(seatOf(opened(), 'uuid-carol')).toBeUndefined();
		expect(seatOf(opened(), undefined)).toBeUndefined();
	});

	it('knows the seat of a copy of the device without anybody signed in', () => {
		expect(seatOf({ ...opened(), playerColor: 'black' }, undefined)).toMatchObject({
			color: 'black',
			me: { username: 'bob' },
			rival: { username: 'ada' },
		});
	});

	it('knows the colour and the rival of whoever plays', () => {
		expect(seatOf(opened(), 'uuid-ada')).toMatchObject({
			color: 'white',
			me: { username: 'ada' },
			rival: { username: 'bob' },
		});
		expect(seatOf(opened(), 'uuid-bob')).toMatchObject({
			color: 'black',
			me: { username: 'bob' },
			rival: { username: 'ada' },
		});
	});
});

describe('liveHeadline', () => {
	const asWhite = { color: 'white', rival: BOB } as const;
	const asBlack = { color: 'black', rival: BOB } as const;

	it('says the connection is lost before whose turn it is', () => {
		expect(liveHeadline(asWhite, standing({ isConnected: false })).key).toBe(
			I18n.match.LIVE_RECONNECTING,
		);
	});

	it('says that the draw was declined before whose turn it is', () => {
		expect(liveHeadline(asWhite, standing({ isDrawDeclined: true }))).toEqual({
			key: I18n.match.LIVE_DRAW_DECLINED,
			params: { username: 'bob' },
		});
	});

	it.each([
		['sent', I18n.match.LIVE_UNDO_SENT],
		['received', I18n.match.LIVE_UNDO_RECEIVED],
		['refused', I18n.match.LIVE_UNDO_REFUSED],
	] as const)('says that an undo was %s before whose turn it is', (undo, key) => {
		expect(liveHeadline(asWhite, standing({ undo })).key).toBe(key);
	});

	it('says whose turn it is', () => {
		expect(liveHeadline(asWhite, standing()).key).toBe(I18n.match.YOUR_MOVE);
		expect(liveHeadline(asWhite, standing({ isMyTurn: false }))).toEqual({
			key: I18n.match.LIVE_RIVAL_TURN,
			params: { username: 'bob' },
		});
	});

	it.each([
		['checkmate', I18n.match.CHECKMATE_WON, I18n.match.CHECKMATE_LOST],
		['resigned', I18n.match.LIVE_RESIGNED_WON, I18n.match.RESIGNED],
		['timeout', I18n.match.LIVE_TIMEOUT_WON, I18n.match.LIVE_TIMEOUT_LOST],
		['abandoned', I18n.match.LIVE_ABANDONED_WON, I18n.match.LIVE_ABANDONED_LOST],
	] as const)('tells each player how a game ended by %s', (status, won, lost) => {
		expect(liveHeadline(asWhite, standing({ status, result: '1-0' })).key).toBe(won);
		expect(liveHeadline(asBlack, standing({ status, result: '1-0' })).key).toBe(lost);
	});

	it('tells a loss against somebody unable to mate from a defeat', () => {
		expect(liveHeadline(asWhite, standing({ status: 'timeout', result: '1/2-1/2' })).key).toBe(
			I18n.match.LIVE_TIMEOUT_DRAWN,
		);
	});
});

describe('endingHeadline', () => {
	const over = opened({ status: 'over', result: '1-0', termination: 'resignation' });

	it('has nothing to tell whoever did not play the game', () => {
		expect(endingHeadline({ kind: 'own', game: gameRow() }, 'resigned')).toBeUndefined();
		expect(endingHeadline(over, 'resigned')).toBeUndefined();
	});

	it('has nobody to name when the rival deleted their account', () => {
		const alone = opened({ status: 'over', result: '1-0', black: { kind: 'anonymous' } });

		expect(endingHeadline({ ...alone, playerColor: 'white' }, 'resigned')).toBeUndefined();
	});

	it('tells each player how it ended, as when it was live', () => {
		expect(endingHeadline({ ...over, playerColor: 'white' }, 'resigned')).toEqual({
			key: I18n.match.LIVE_RESIGNED_WON,
			params: { username: 'bob' },
		});
		expect(endingHeadline({ ...over, playerColor: 'black' }, 'resigned')).toEqual({
			key: I18n.match.RESIGNED,
		});
	});
});
