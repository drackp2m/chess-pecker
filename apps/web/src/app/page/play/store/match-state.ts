import type { GameEvent, GameExploration } from '@chesspecker/api-definitions';
import {
	ChessBoard,
	ChessFen,
	ChessGameRecord,
	ChessMove,
	ChessMoveGenerator,
	ChessMoveRecord,
	ChessNotation,
	ChessPosition,
	PieceColor,
	Square,
} from '@chesspecker/chess';

import { BoardTransition } from '@app/definition/board-animation.type';
import type { TranslationRef } from '@app/definition/i18n.type';
import { MatchOpponentModel, MatchPhase, MatchSnapshot } from '@app/definition/match.type';
import { STOCKFISH_ELO_LEVELS } from '@app/page/play/service/stockfish-opponent.service';
import type { StockfishElo } from '@app/page/play/service/stockfish-opponent.service';

export interface PendingPromotion {
	readonly from: Square;
	readonly to: Square;
}

export interface MatchLine {
	readonly positions: readonly ChessPosition[];
	readonly moves: readonly ChessMoveRecord[];
	readonly cursor: number;
}

export interface MatchStoreProps {
	uuid: string | undefined;
	positions: readonly ChessPosition[];
	moves: readonly ChessMoveRecord[];
	record: readonly GameEvent[];
	explorations: readonly GameExploration[];
	cursor: number;
	exploration: MatchLine | undefined;
	playerColor: PieceColor;
	opponentModel: MatchOpponentModel;
	stockfishElo: StockfishElo;
	showAnalysis: boolean | undefined;
	orientation: PieceColor;
	selected: Square | undefined;
	pendingPromotion: PendingPromotion | undefined;
	announced: ChessMove | undefined;
	transition: BoardTransition | undefined;
	status: MatchPhase;
	drawOfferedAt: number | undefined;
	isOpponentThinking: boolean;
	notationError: TranslationRef | undefined;
}

export const DEFAULT_ELO: StockfishElo = 2300;

export function buildInitialState(
	playerColor: PieceColor = 'white',
	start: ChessPosition = ChessFen.initial(),
): MatchStoreProps {
	return {
		uuid: undefined,
		positions: [start],
		moves: [],
		record: [],
		explorations: [],
		cursor: 0,
		exploration: undefined,
		playerColor,
		opponentModel: 'legacy',
		stockfishElo: DEFAULT_ELO,
		showAnalysis: undefined,
		orientation: playerColor,
		selected: undefined,
		pendingPromotion: undefined,
		announced: undefined,
		transition: undefined,
		status: 'playing',
		drawOfferedAt: undefined,
		isOpponentThinking: false,
		notationError: undefined,
	};
}

export function positionAt(line: MatchLine): ChessPosition {
	return line.positions[line.cursor] ?? line.positions.at(-1) ?? ChessFen.initial();
}

export function playOnLine(line: MatchLine, move: ChessMove): MatchLine {
	const position = positionAt(line);
	const record: ChessMoveRecord = {
		...move,
		san: ChessNotation.describe(position, move),
		fullmoveNumber: position.fullmoveNumber,
	};

	return {
		positions: [...line.positions.slice(0, line.cursor + 1), ChessBoard.apply(position, move)],
		moves: [...line.moves.slice(0, line.cursor), record],
		cursor: line.cursor + 1,
	};
}

export function lineStatus(positions: readonly ChessPosition[]): MatchPhase {
	const position = positions.at(-1) ?? ChessFen.initial();

	return ChessMoveGenerator.status(position, positions.slice(0, -1));
}

export function replayLine(start: ChessPosition, notations: readonly string[]): MatchLine {
	let line: MatchLine = { positions: [start], moves: [], cursor: 0 };

	for (const notation of notations) {
		const move = ChessNotation.parse(positionAt(line), notation);

		if (undefined === move) {
			break;
		}

		line = playOnLine(line, move);
	}

	return line;
}

export function restoredState(snapshot: MatchSnapshot): MatchStoreProps {
	const start = ChessFen.isValid(snapshot.startFen)
		? ChessFen.parse(snapshot.startFen)
		: ChessFen.initial();
	const { line, record } = replayRecord(start, snapshot);

	return {
		...buildInitialState(snapshot.playerColor, start),
		uuid: snapshot.uuid,
		positions: line.positions,
		moves: line.moves,
		record,
		explorations: snapshot.explorations,
		cursor: line.cursor,
		opponentModel: snapshot.opponentModel,
		stockfishElo: normalizeElo(snapshot.stockfishElo),
		showAnalysis: snapshot.showAnalysis,
		orientation: snapshot.orientation,
		status: isAgreedEnding(snapshot.status) ? snapshot.status : lineStatus(line.positions),
	};
}

function replayRecord(
	start: ChessPosition,
	snapshot: MatchSnapshot,
): { readonly line: MatchLine; readonly record: readonly GameEvent[] } {
	const replay = ChessGameRecord.replay(ChessFen.serialize(start), snapshot.record);

	if ('line' === replay.kind) {
		return {
			line: { positions: replay.positions, moves: replay.moves, cursor: replay.cursor },
			record: snapshot.record,
		};
	}

	const line = replayLine(start, snapshot.moves);

	return { line, record: line.moves.map((move) => ChessNotation.describeLong(move)) };
}

export function snapshotOf(state: {
	readonly uuid: string | undefined;
	readonly positions: readonly ChessPosition[];
	readonly moves: readonly ChessMoveRecord[];
	readonly record: readonly GameEvent[];
	readonly explorations: readonly GameExploration[];
	readonly playerColor: PieceColor;
	readonly opponentModel: MatchOpponentModel;
	readonly stockfishElo: StockfishElo;
	readonly showAnalysis: boolean | undefined;
	readonly orientation: PieceColor;
	readonly status: MatchPhase;
}): MatchSnapshot {
	return {
		uuid: state.uuid,
		startFen: ChessFen.serialize(state.positions[0] ?? ChessFen.initial()),
		record: state.record,
		explorations: state.explorations,
		moves: state.moves.map((move) => ChessNotation.describeLong(move)),
		playerColor: state.playerColor,
		opponentModel: state.opponentModel,
		stockfishElo: state.stockfishElo,
		showAnalysis: state.showAnalysis,
		orientation: state.orientation,
		status: state.status,
	};
}

export function isAgreedEnding(status: MatchPhase): boolean {
	return 'resigned' === status || 'agreed' === status;
}

export function normalizeElo(elo: number): StockfishElo {
	return STOCKFISH_ELO_LEVELS.find((level) => level === elo) ?? DEFAULT_ELO;
}
