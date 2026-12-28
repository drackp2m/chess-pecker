import type { ReplicaGameKind } from '@chesspecker/api-definitions';
import {
	ChessEvent,
	ChessExploration,
	DrawReason,
	MatchStatus,
	PieceColor,
} from '@chesspecker/chess';

export type MatchOpponentModel = 'legacy' | 'stockfish';

export type MatchPhase = MatchStatus | 'resigned' | 'agreed' | 'timeout' | 'abandoned';

export type GameKind = 'engine' | 'local';

export type StoredGameKind = ReplicaGameKind;

export type GameResult = '1-0' | '0-1' | '1/2-1/2';

export type GameTermination =
	'checkmate' | 'stalemate' | DrawReason | 'resignation' | 'agreement' | 'timeout' | 'abandonment';

export interface MatchSnapshot {
	readonly uuid: string | undefined;
	readonly startFen: string;
	readonly record: readonly ChessEvent[];
	readonly explorations: readonly ChessExploration[];
	readonly playerColor: PieceColor;
	readonly opponentModel: MatchOpponentModel;
	readonly stockfishElo: number;
	readonly showAnalysis: boolean | undefined;
	readonly orientation: PieceColor;
	readonly status: MatchPhase;
	readonly boardSeed?: number | undefined;
}
