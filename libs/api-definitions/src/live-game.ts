import type { ChessEvent } from '@chesspecker/chess';
import { z } from 'zod';

import { uciSchema } from './game';
import type { GameResult, GameStatus, GameTermination } from './game';
import type { UserSummary } from './user';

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
	readonly createdAt: string;
}

export type LiveGameRefusal =
	'invalid' | 'failed' | 'not-found' | 'over' | 'stale' | 'not-your-turn' | 'illegal-move';

export type LiveGameReply =
	| { readonly kind: 'done'; readonly game: LiveGame }
	| { readonly kind: 'refused'; readonly reason: LiveGameRefusal; readonly game?: LiveGame };

export const liveGameRequestSchema = z.object({ uuid: z.uuid() });

export type LiveGameRequest = z.output<typeof liveGameRequestSchema>;

export const playLiveMoveRequestSchema = z.object({
	uuid: z.uuid(),
	known: z.number().int().nonnegative(),
	move: uciSchema,
});

export type PlayLiveMoveRequest = z.output<typeof playLiveMoveRequestSchema>;
