import type { GameEvent, GameExploration, ReplicaGameKind } from '@chesspecker/api-definitions';
import { DrawReason, MatchStatus, PieceColor } from '@chesspecker/chess';

export type MatchOpponentModel = 'legacy' | 'stockfish';

export type MatchPhase = MatchStatus | 'resigned' | 'agreed';

export type GameKind = 'engine' | 'local';

export type StoredGameKind = ReplicaGameKind;

export type GameResult = '1-0' | '0-1' | '1/2-1/2';

export type GameTermination =
	'checkmate' | 'stalemate' | DrawReason | 'resignation' | 'agreement' | 'timeout';

export interface MatchSnapshot {
	readonly uuid: string | undefined;
	readonly startFen: string;
	readonly record: readonly GameEvent[];
	readonly explorations: readonly GameExploration[];
	readonly moves: readonly string[];
	readonly playerColor: PieceColor;
	readonly opponentModel: MatchOpponentModel;
	readonly stockfishElo: number;
	readonly showAnalysis: boolean | undefined;
	readonly orientation: PieceColor;
	readonly status: MatchPhase;
}
