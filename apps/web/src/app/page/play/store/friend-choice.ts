import type { CreateGameInvitationRequest, FriendUser } from '@chesspecker/api-definitions';
import { PieceColor } from '@chesspecker/chess';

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
): CreateGameInvitationRequest | undefined {
	if (undefined === choice.friend) {
		return undefined;
	}

	const startFen = fen.trim();

	return {
		inviteeUuid: choice.friend.uuid,
		inviterColor: choice.color,
		timeControl: choice.timeControl,
		...('' === startFen ? {} : { startFen }),
	};
}
