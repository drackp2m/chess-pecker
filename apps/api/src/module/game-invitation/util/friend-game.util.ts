import { randomInt } from 'node:crypto';

import type { GameColor } from '@chesspecker/api-definitions';

import { Game } from '../../game/game.entity';
import { GameInvitation } from '../game-invitation.entity';

export function buildFriendGame(invitation: GameInvitation): Game {
	const { inviter, invitee, startFen, timeControl } = invitation;
	const isInviterWhite = 'white' === (invitation.inviterColor ?? drawColor());

	return new Game({
		owner: inviter,
		kind: 'friend',
		white: isInviterWhite ? inviter : invitee,
		black: isInviterWhite ? invitee : inviter,
		startFen,
		timeControl,
		record: [],
		status: 'playing',
	});
}

function drawColor(): GameColor {
	return 0 === randomInt(2) ? 'white' : 'black';
}
