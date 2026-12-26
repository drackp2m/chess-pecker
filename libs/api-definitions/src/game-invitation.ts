import { z } from 'zod';

import { GAME_COLORS } from './game';
import type { GameColor } from './game';
import { OFFERED_TIME_CONTROLS, timeControlSchema } from './time-control';
import type { UserSummary } from './user';

export interface GameInvitation {
	readonly uuid: string;
	readonly inviter: UserSummary;
	readonly invitee: UserSummary;
	readonly inviterColor: GameColor | null;
	readonly timeControl: string;
	readonly startFen: string;
	readonly rematchOfUuid: string | null;
	readonly gameUuid: string | null;
	readonly confirmWithinMs: number | null;
	readonly createdAt: string;
}

export interface GameInvitations {
	readonly received: readonly GameInvitation[];
	readonly sent: readonly GameInvitation[];
}

export const createGameInvitationRequestSchema = z
	.object({
		inviteeUuid: z.uuid(),
		inviterColor: z.enum(GAME_COLORS).nullable(),
		timeControl: timeControlSchema.refine((value) => OFFERED_TIME_CONTROLS.includes(value), {
			message: 'is not offered',
		}),
		startFen: z.string().min(1).max(100).optional(),
		startPositionUuid: z.uuid().optional(),
	})
	.refine(
		({ startFen, startPositionUuid }) => undefined === startFen || undefined === startPositionUuid,
		{ message: 'startFen and startPositionUuid exclude each other' },
	);

export type CreateGameInvitationRequest = z.input<typeof createGameInvitationRequestSchema>;

export const rematchRequestSchema = z.object({ gameUuid: z.uuid() });

export type RematchRequest = z.input<typeof rematchRequestSchema>;
