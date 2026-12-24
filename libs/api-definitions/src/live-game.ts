import type { ChessEvent } from '@chesspecker/chess';
import { z } from 'zod';

import type { DrawOffer } from './draw-offer';
import { uciSchema } from './game';
import type { GameColor, GameResult, GameStatus, GameTermination } from './game';
import type { UserSummary } from './user';

export type PresenceState = 'here' | 'away' | 'offline';

export interface LivePresence {
	readonly state: PresenceState;
	readonly claimAtMs: number | null;
}

export interface LiveGame {
	readonly uuid: string;
	readonly white: UserSummary | null;
	readonly black: UserSummary | null;
	readonly startFen: string;
	readonly timeControl: string;
	readonly record: readonly ChessEvent[];
	readonly elapsedMs: readonly number[];
	readonly nowMs: number;
	readonly status: GameStatus;
	readonly result: GameResult | null;
	readonly termination: GameTermination | null;
	readonly drawOffer: DrawOffer | null;
	readonly presence: Readonly<Record<GameColor, LivePresence>>;
	readonly createdAt: string;
}

export type LiveGameRefusal =
	| 'invalid'
	| 'failed'
	| 'not-found'
	| 'over'
	| 'stale'
	| 'not-your-turn'
	| 'illegal-move'
	| 'too-soon'
	| 'no-offer'
	| 'not-claimable';

export type LiveGameReply =
	| { readonly kind: 'done'; readonly game: LiveGame }
	| { readonly kind: 'refused'; readonly reason: LiveGameRefusal; readonly game?: LiveGame };

export const liveGameRequestSchema = z.object({ uuid: z.uuid() });

export type LiveGameRequest = z.output<typeof liveGameRequestSchema>;

export const openLiveGameRequestSchema = z.object({ uuid: z.uuid(), isWatching: z.boolean() });

export type OpenLiveGameRequest = z.output<typeof openLiveGameRequestSchema>;

export const playLiveMoveRequestSchema = z.object({
	uuid: z.uuid(),
	known: z.number().int().nonnegative(),
	move: uciSchema,
});

export type PlayLiveMoveRequest = z.output<typeof playLiveMoveRequestSchema>;

export const answerDrawRequestSchema = z.object({ uuid: z.uuid(), isAccepted: z.boolean() });

export type AnswerDrawRequest = z.output<typeof answerDrawRequestSchema>;
