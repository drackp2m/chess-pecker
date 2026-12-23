import type { FriendUser } from '@chesspecker/api-definitions';
import { describe, expect, it } from 'vitest';

import { INITIAL_FRIEND_CHOICE, invitationOf } from '@app/page/play/store/friend-choice';

const BOB: FriendUser = { uuid: 'uuid-bob', username: 'bob', role: 'registered' };

const ENDGAME = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';

describe('invitationOf', () => {
	it('invites nobody until a friend is chosen', () => {
		expect(invitationOf(INITIAL_FRIEND_CHOICE, '')).toBeUndefined();
	});

	it('says nothing of the position when the field is empty', () => {
		expect(invitationOf({ ...INITIAL_FRIEND_CHOICE, friend: BOB }, '  ')).toEqual({
			inviteeUuid: 'uuid-bob',
			inviterColor: null,
			timeControl: '600',
		});
	});

	it('carries the colour, the clock and the position chosen', () => {
		const choice = { friend: BOB, color: 'black', timeControl: '600~3' } as const;

		expect(invitationOf(choice, ` ${ENDGAME} `)).toEqual({
			inviteeUuid: 'uuid-bob',
			inviterColor: 'black',
			timeControl: '600~3',
			startFen: ENDGAME,
		});
	});
});
