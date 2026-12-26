import type { CreateGameInvitationRequest, FriendUser } from '@chesspecker/api-definitions';
import { PieceColor } from '@chesspecker/chess';

import { StartPosition } from '@app/use-case/get-start-position.use-case';

export interface FriendChoice {
	readonly friend: FriendUser | undefined;
	readonly color: PieceColor | null;
	readonly timeControl: string;
}

export const INITIAL_FRIEND_CHOICE: FriendChoice = {
	friend: undefined,
	color: null,
	timeControl: '600',
};

export function invitationOf(
	choice: FriendChoice,
	fen: string,
	start?: StartPosition,
): CreateGameInvitationRequest | undefined {
	if (undefined === choice.friend) {
		return undefined;
	}

	return {
		inviteeUuid: choice.friend.uuid,
		inviterColor: choice.color,
		timeControl: choice.timeControl,
		...startOf(fen, start),
	};
}

function startOf(
	fen: string,
	start: StartPosition | undefined,
): Pick<CreateGameInvitationRequest, 'startFen' | 'startPositionUuid'> {
	const startFen = fen.trim();

	if (true === start?.isOnServer) {
		return { startPositionUuid: start.uuid };
	}

	return '' === startFen ? {} : { startFen };
}
