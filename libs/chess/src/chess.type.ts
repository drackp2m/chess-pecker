export type PieceColor = 'white' | 'black';

export type PieceType = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

export type PromotionPieceType = Exclude<PieceType, 'king' | 'pawn'>;

export type ChessFile = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'h';

export type ChessRank = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8';

export type Square = `${ChessFile}${ChessRank}`;

export type CastlingSide = 'king' | 'queen';

export type DrawReason = 'insufficient-material' | 'fifty-move' | 'threefold-repetition';

export type MatchStatus = 'playing' | 'checkmate' | 'stalemate' | DrawReason;

export interface Piece {
	readonly type: PieceType;
	readonly color: PieceColor;
}

export interface CastlingRights {
	readonly whiteKing: boolean;
	readonly whiteQueen: boolean;
	readonly blackKing: boolean;
	readonly blackQueen: boolean;
}

/**
 * A single move. Optional traits are modelled as explicit `undefined` unions
 * instead of optional keys because the project enables `exactOptionalPropertyTypes`.
 */
export interface ChessMove {
	readonly from: Square;
	readonly to: Square;
	readonly piece: PieceType;
	readonly color: PieceColor;
	readonly captured: PieceType | undefined;
	readonly promotion: PromotionPieceType | undefined;
	readonly castling: CastlingSide | undefined;
	readonly isEnPassant: boolean;
}

/** A move that has already been played, together with its algebraic notation. */
export interface ChessMoveRecord extends ChessMove {
	readonly san: string;
	readonly fullmoveNumber: number;
}

/** Immutable snapshot of a game: everything a FEN string encodes. */
export interface ChessPosition {
	/** 64 slots, index 0 is `a8` and index 63 is `h1`. */
	readonly board: readonly (Piece | undefined)[];
	readonly turn: PieceColor;
	readonly castling: CastlingRights;
	readonly enPassant: Square | undefined;
	readonly halfmoveClock: number;
	readonly fullmoveNumber: number;
}

export type PgnResult = '1-0' | '0-1' | '1/2-1/2' | '*';

export type PgnHeaders = Readonly<Record<string, string>>;

export interface PgnMoveTime {
	readonly clockMs?: number;
	readonly tookMs?: number;
}

export interface PgnGame {
	readonly kind: 'game';
	readonly headers: PgnHeaders;
	readonly startFen: string;
	readonly moves: readonly ChessMoveRecord[];
	readonly times?: readonly PgnMoveTime[];
	readonly result: PgnResult;
}

export interface PgnFailure {
	readonly kind: 'failure';
	readonly headers: PgnHeaders;
	readonly reason: 'invalid-fen' | 'illegal-move';
	readonly token: string;
}

export type PgnEntry = PgnGame | PgnFailure;

export type PgnDocument = Omit<PgnGame, 'kind'>;

export interface PgnOutline {
	readonly headers: PgnHeaders;
	readonly key: string;
	readonly start: number;
	readonly end: number;
}

export type ChessEvent = string | number;

export interface ChessExploration {
	readonly at: number;
	readonly events: readonly ChessEvent[];
}

export interface ChessRecordAnchor {
	readonly at: number;
	readonly moves: readonly string[];
}

export interface ChessReplay {
	readonly positions: readonly ChessPosition[];
	readonly moves: readonly ChessMoveRecord[];
	readonly cursor: number;
}

export interface ChessReplaySuccess extends ChessReplay {
	readonly kind: 'replay';
}

export interface ChessReplayFailure {
	readonly kind: 'failure';
	readonly reason: 'invalid-fen' | 'illegal-move' | 'invalid-step';
	readonly index: number;
}

export type ChessReplayResult = ChessReplaySuccess | ChessReplayFailure;

export interface ChessExplorationRepair {
	readonly explorations: ChessExploration[];
	readonly dropped: number;
}
