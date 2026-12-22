import { PuzzleMove } from '@app/definition/puzzle.type';

export type TimelineLineKind = 'main' | 'variation' | 'freePlay';

export interface TimelineLine {
	readonly id: number;
	readonly parent: number | undefined;
	readonly ply: number;
	readonly moves: readonly PuzzleMove[];
	readonly kind: TimelineLineKind;
	readonly run: number | undefined;
}

export interface TimelineHead {
	readonly line: number;
	readonly ply: number;
}

export interface Timeline {
	readonly lines: readonly TimelineLine[];
	readonly head: TimelineHead;
}
