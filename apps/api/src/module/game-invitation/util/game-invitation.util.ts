import type { GameInvitation as GameInvitationResponse } from '@chesspecker/api-definitions';

import { toIsoDate } from '../../../shared/util/to-iso-date';
import { presentUserSummary } from '../../user/util/user-summary.util';
import { GameInvitation } from '../game-invitation.entity';

import { confirmWithinMs } from './invitation-window.util';

export function presentInvitation(invitation: GameInvitation): GameInvitationResponse {
	return {
		uuid: invitation.uuid,
		inviter: presentUserSummary(invitation.inviter),
		invitee: presentUserSummary(invitation.invitee),
		inviterColor: invitation.inviterColor ?? null,
		timeControl: invitation.timeControl,
		startFen: invitation.startFen,
		rematchOfUuid: invitation.rematchOf?.uuid ?? null,
		gameUuid: invitation.game?.uuid ?? null,
		confirmWithinMs: confirmWithinMs(invitation.readyAt),
		createdAt: toIsoDate(invitation.createdAt),
	};
}
