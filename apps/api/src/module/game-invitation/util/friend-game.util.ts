import { randomInt } from 'node:crypto';

import type { GameColor } from '@chesspecker/api-definitions';
import type { EntityManager } from '@mikro-orm/core';

import { Game } from '../../game/game.entity';
import { GameInvitationStatus } from '../definition/game-invitation-status.enum';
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
		startPosition: invitation.startPosition ?? null,
		timeControl,
		record: [],
		elapsedMs: [],
		status: 'playing',
	});
}

export function startFriendGame(entityManager: EntityManager, invitation: GameInvitation): void {
	const game = buildFriendGame(invitation);

	entityManager.persist(game);
	invitation.game = game;
	invitation.status = GameInvitationStatus.Accepted;
	invitation.readyAt = null;
}

function drawColor(): GameColor {
	return 0 === randomInt(2) ? 'white' : 'black';
}
