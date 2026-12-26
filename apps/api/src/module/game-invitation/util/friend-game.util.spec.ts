import type { GameColor } from '@chesspecker/api-definitions';

import { Position } from '../../position/position.entity';
import { User } from '../../user/user.entity';
import { GameInvitation } from '../game-invitation.entity';

import { buildFriendGame } from './friend-game.util';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('buildFriendGame', () => {
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	const invitation = (inviterColor: GameColor | null): GameInvitation =>
		new GameInvitation({
			inviter: ada,
			invitee: bob,
			inviterColor,
			timeControl: '600~3',
			startFen: START_FEN,
		});

	it('starts an empty game with the clock and the position of the invitation', () => {
		expect(buildFriendGame(invitation('white'))).toMatchObject({
			kind: 'friend',
			owner: ada,
			timeControl: '600~3',
			startFen: START_FEN,
			record: [],
			elapsedMs: [],
			status: 'playing',
		});
	});

	it('keeps the link to the saved position it starts from', () => {
		const startPosition = new Position({ uuid: 'position' });
		const linked = Object.assign(invitation(null), { startPosition });

		expect(buildFriendGame(linked).startPosition).toBe(startPosition);
	});

	it('gives the inviter the colour they asked for', () => {
		expect(buildFriendGame(invitation('white'))).toMatchObject({ white: ada, black: bob });
		expect(buildFriendGame(invitation('black'))).toMatchObject({ white: bob, black: ada });
	});

	it('gives each of them one side when the colour is left to chance', () => {
		const { white, black } = buildFriendGame(invitation(null));

		expect(new Set([white, black])).toEqual(new Set([ada, bob]));
	});
});
