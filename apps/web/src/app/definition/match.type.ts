import { DrawReason, MatchStatus, PieceColor } from '@app/definition/chess.type';

export type MatchOpponentModel = 'legacy' | 'stockfish';

export type MatchPhase = MatchStatus | 'resigned' | 'agreed';

export type GameKind = 'engine' | 'local';

export type GameResult = '1-0' | '0-1' | '1/2-1/2';

export type GameTermination = 'checkmate' | 'stalemate' | DrawReason | 'resignation' | 'agreement';

export interface MatchSnapshot {
	readonly uuid: string | undefined;
	readonly startFen: string;
	readonly moves: readonly string[];
	readonly playerColor: PieceColor;
	readonly opponentModel: MatchOpponentModel;
	readonly stockfishElo: number;
	readonly showAnalysis: boolean | undefined;
	readonly orientation: PieceColor;
	readonly status: MatchPhase;
}
