import { describe, expect, it } from 'vitest';

import {
	GAME_RECEIVED,
	friendGameRow,
	liveGame,
	liveGameRow,
	syncFriendGame,
} from '@app/testing/game.harness';
import { FriendGameMapper } from '@app/util/friend-game-mapper';

const SAVED = new Date(GAME_RECEIVED);

describe('FriendGameMapper.toRow', () => {
	it('keeps nothing of a game of others', () => {
		expect(FriendGameMapper.toRow(syncFriendGame(), 'uuid-carol', SAVED)).toBeUndefined();
		expect(FriendGameMapper.toRow(liveGame(), 'uuid-carol', SAVED)).toBeUndefined();
	});

	it('keeps a game being played with when it was kept', () => {
		expect(FriendGameMapper.toRow(liveGame(), 'uuid-bob', SAVED)).toEqual(
			liveGameRow({ playerColor: 'black', savedAt: SAVED }),
		);
	});

	it('keeps the whole game from the side of whoever played it', () => {
		expect(FriendGameMapper.toRow(syncFriendGame(), 'uuid-ada', SAVED)).toEqual(friendGameRow());
		expect(FriendGameMapper.toRow(syncFriendGame(), 'uuid-bob', SAVED)).toEqual(
			friendGameRow({ playerColor: 'black' }),
		);
	});

	it('keeps the saved position it started from', () => {
		const game = syncFriendGame({ startPositionUuid: 'position-1' });

		expect(FriendGameMapper.toRow(game, 'uuid-ada', SAVED)).toMatchObject({
			startPositionUuid: 'position-1',
		});
	});

	it('keeps what its player explored', () => {
		const explorations = [{ at: 1, events: ['c7c5'] }];

		expect(
			FriendGameMapper.toRow(liveGame({ record: ['e2e4'], explorations }), 'uuid-ada', SAVED),
		).toMatchObject({ explorations });
	});

	it('keeps nothing of the draw offers nor of who was there', () => {
		const ended = liveGame({ status: 'over', result: '0-1', termination: 'timeout' });
		const row = FriendGameMapper.toRow(ended, 'uuid-ada', SAVED);

		expect(row).toMatchObject({ result: '0-1', termination: 'timeout' });
		expect(row).not.toHaveProperty('drawOffer');
		expect(row).not.toHaveProperty('presence');
	});
});

describe('FriendGameMapper.toDetail', () => {
	it('leaves without a name whoever deleted their account', () => {
		expect(FriendGameMapper.toDetail(friendGameRow({ black: null })).black).toEqual({
			kind: 'anonymous',
		});
	});

	it('shows the game as the server would', () => {
		expect(FriendGameMapper.toDetail(friendGameRow())).toMatchObject({
			kind: 'friend',
			white: { kind: 'user', user: { uuid: 'uuid-ada', username: 'ada' } },
			black: { kind: 'user', user: { uuid: 'uuid-bob', username: 'bob' } },
			timeControl: '600',
			status: 'over',
			result: '1-0',
			termination: 'resignation',
		});
	});
});
