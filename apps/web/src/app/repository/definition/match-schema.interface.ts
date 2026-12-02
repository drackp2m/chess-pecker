import { DBSchema } from 'idb';

export const CURRENT_MATCH = 'current';

type MatchRowColor = 'white' | 'black';

export interface MatchRow {
	readonly id: typeof CURRENT_MATCH;
	readonly startFen: string;
	readonly moves: readonly string[];
	readonly playerColor: MatchRowColor;
	readonly opponentModel: 'legacy' | 'stockfish';
	readonly stockfishElo: number;
	readonly showAnalysis: boolean | undefined;
	readonly orientation: MatchRowColor;
	readonly status: 'idle' | 'playing' | 'checkmate' | 'stalemate' | 'draw' | 'resigned' | 'agreed';
	readonly updatedAt: Date;
}

export interface MatchSchema extends DBSchema {
	match: {
		key: typeof CURRENT_MATCH;
		value: MatchRow;
	};
}
