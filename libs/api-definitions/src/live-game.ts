import type { ChessEvent, ChessExploration } from '@chesspecker/chess';
import { z } from 'zod';

import type { DrawOffer } from './draw-offer';
import { gameExplorationSchema, uciSchema } from './game';
import type { GameColor, GameResult, GameStatus, GameTermination } from './game';
import type { UndoRefusal } from './undo';
import type { UserSummary } from './user';

export type PresenceState = 'here' | 'away' | 'offline';

export interface LivePresence {
	readonly state: PresenceState;
	readonly claimAtMs: number | null;
}

export interface FriendGame {
	readonly uuid: string;
	readonly white: UserSummary | null;
	readonly black: UserSummary | null;
	readonly startFen: string;
	readonly startPositionUuid?: string;
	readonly timeControl: string;
	readonly record: readonly ChessEvent[];
	readonly elapsedMs: readonly number[];
	readonly explorations: readonly ChessExploration[];
	readonly nowMs: number;
	readonly status: GameStatus;
	readonly result: GameResult | null;
	readonly termination: GameTermination | null;
	readonly createdAt: string;
	readonly updatedAt: string;
}

export interface LiveGame extends FriendGame {
	readonly drawOffer: DrawOffer | null;
	readonly pendingUndo: string | null;
	readonly presence: Readonly<Record<GameColor, LivePresence>>;
}

export interface SyncFriendGame extends FriendGame {
	readonly receivedAt: string;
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
	| 'not-claimable'
	| 'no-undo'
	| UndoRefusal;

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

export const exploreLiveGameRequestSchema = z.object({
	uuid: z.uuid(),
	index: z.number().int().nonnegative(),
	exploration: gameExplorationSchema,
});

export type ExploreLiveGameRequest = z.output<typeof exploreLiveGameRequestSchema>;

export const askUndoRequestSchema = z.object({
	uuid: z.uuid(),
	known: z.number().int().nonnegative(),
	back: z.number().int().positive(),
	move: uciSchema,
});

export type AskUndoRequest = z.output<typeof askUndoRequestSchema>;

export const answerUndoRequestSchema = z.object({
	uuid: z.uuid(),
	known: z.number().int().nonnegative(),
	isAccepted: z.boolean(),
});

export type AnswerUndoRequest = z.output<typeof answerUndoRequestSchema>;

export const answerDrawRequestSchema = z.object({ uuid: z.uuid(), isAccepted: z.boolean() });

export type AnswerDrawRequest = z.output<typeof answerDrawRequestSchema>;
