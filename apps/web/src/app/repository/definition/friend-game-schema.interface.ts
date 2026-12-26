import type { UserSummary } from '@chesspecker/api-definitions';
import { ChessEvent, ChessExploration, PieceColor } from '@chesspecker/chess';
import { DBSchema } from 'idb';

import { GameResult, GameTermination } from '@app/definition/match.type';

export interface UnansweredMove {
	readonly known: number;
	readonly move: string;
	readonly playedAt: Date;
}

export interface UnansweredExploration {
	readonly index?: number;
	readonly exploration: ChessExploration;
}

export interface UnansweredPlay {
	readonly move: UnansweredMove | null;
	readonly explorations: readonly UnansweredExploration[];
}

export interface FriendGameContent {
	readonly uuid: string;
	readonly kind: 'friend';
	readonly white: UserSummary | null;
	readonly black: UserSummary | null;
	readonly playerColor: PieceColor;
	readonly startFen: string;
	readonly startPositionUuid?: string;
	readonly timeControl: string;
	readonly record: readonly ChessEvent[];
	readonly elapsedMs: readonly number[];
	readonly explorations?: readonly ChessExploration[];
	readonly nowMs: number;
	readonly createdAt: Date;
	readonly updatedAt: Date;
}

export interface FinishedFriendGameRow extends FriendGameContent {
	readonly status: 'over';
	readonly result: GameResult;
	readonly termination: GameTermination | null;
}

export interface OngoingFriendGameRow extends FriendGameContent {
	readonly status: 'playing';
	readonly result: null;
	readonly termination: null;
	readonly savedAt: Date;
	readonly unanswered?: UnansweredPlay;
}

export type FriendGameRow = FinishedFriendGameRow | OngoingFriendGameRow;

export interface FriendGameSchema extends DBSchema {
	friendGame: {
		key: string;
		value: FriendGameRow;
	};
}
