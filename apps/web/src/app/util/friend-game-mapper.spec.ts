import { describe, expect, it } from 'vitest';

import { friendGameRow, liveGame, syncFriendGame } from '@app/testing/game.harness';
import { FriendGameMapper } from '@app/util/friend-game-mapper';

describe('FriendGameMapper.toRow', () => {
	it('keeps nothing of a game of others or still being played', () => {
		expect(FriendGameMapper.toRow(syncFriendGame(), 'uuid-carol')).toBeUndefined();
		expect(FriendGameMapper.toRow(liveGame(), 'uuid-ada')).toBeUndefined();
	});

	it('keeps the whole game from the side of whoever played it', () => {
		expect(FriendGameMapper.toRow(syncFriendGame(), 'uuid-ada')).toEqual(friendGameRow());
		expect(FriendGameMapper.toRow(syncFriendGame(), 'uuid-bob')).toEqual(
			friendGameRow({ playerColor: 'black' }),
		);
	});

	it('keeps nothing of the draw offers nor of who was there', () => {
		const ended = liveGame({ status: 'over', result: '0-1', termination: 'timeout' });
		const row = FriendGameMapper.toRow(ended, 'uuid-ada');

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
