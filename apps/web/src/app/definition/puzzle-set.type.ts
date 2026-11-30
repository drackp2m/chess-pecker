import { Puzzle } from '@app/definition/puzzle.type';

/** A set as the library reads it back: what it is called, and the rows behind its ids. */
export interface StoredPuzzleSet {
	readonly uuid: string;
	readonly name: string;
	readonly puzzles: readonly Puzzle[];
}
