import type { ChessEvent, ChessExploration } from '@chesspecker/chess';

import { Puzzle } from '../../puzzle/puzzle.entity';

import { PuzzleAttemptClosure } from './puzzle-attempt-closure.enum';
import { PuzzleAttemptKind } from './puzzle-attempt-kind.enum';

export interface TrainingAttemptHistory {
	attempts: TrainingAttempt[];
	cursor: string;
	hasMore: boolean;
}

export interface TrainingAttempt {
	uuid: string;
	clientRef?: string;
	kind: PuzzleAttemptKind;
	puzzle: Puzzle;
	roundUuid?: string;
	cycleUuid?: string;
	ordinal: number;
	durationMs: number;
	solved: boolean;
	closure: PuzzleAttemptClosure;
	hintUsed: boolean;
	mistakeCount: number;
	record: ChessEvent[];
	explorations: ChessExploration[];
	createdAt: string;
	updatedAt: string;
}
