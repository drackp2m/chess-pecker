import {
	ChessBoard,
	ChessEvent,
	ChessExploration,
	ChessFen,
	ChessMove,
	ChessMoveGenerator,
	ChessMoveRecord,
	ChessNotation,
	ChessPosition,
	ChessRecord,
	ChessReplay,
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

export interface MatchStoreProps {
	uuid: string | undefined;
	positions: readonly ChessPosition[];
	moves: readonly ChessMoveRecord[];
	record: readonly ChessEvent[];
	explorations: readonly ChessExploration[];
	cursor: number;
	exploration: ChessReplay | undefined;
	undo: ChessReplay | undefined;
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
	drawOfferedPly: number | undefined;
	isOpponentThinking: boolean;
	notationError: TranslationRef | undefined;
	boardSeed: number | undefined;
}

const ACTION_ENDINGS: readonly MatchPhase[] = ['resigned', 'agreed', 'timeout', 'abandoned'];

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
		undo: undefined,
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
		drawOfferedPly: undefined,
		isOpponentThinking: false,
		notationError: undefined,
		boardSeed: undefined,
	};
}

export function positionAt(replay: ChessReplay): ChessPosition {
	return replay.positions[replay.cursor] ?? replay.positions.at(-1) ?? ChessFen.initial();
}

export function playOn(replay: ChessReplay, move: ChessMove): ChessReplay {
	const position = positionAt(replay);
	const record: ChessMoveRecord = {
		...move,
		san: ChessNotation.describe(position, move),
		fullmoveNumber: position.fullmoveNumber,
	};

	return {
		positions: [...replay.positions.slice(0, replay.cursor + 1), ChessBoard.apply(position, move)],
		moves: [...replay.moves.slice(0, replay.cursor), record],
		cursor: replay.cursor + 1,
	};
}

export function playNotationOn(
	replay: ChessReplay,
	notation: string | null,
): ChessReplay | undefined {
	const move = null === notation ? undefined : ChessNotation.parse(positionAt(replay), notation);

	return undefined === move ? undefined : playOn(replay, move);
}

export function lineStatus(positions: readonly ChessPosition[]): MatchPhase {
	const position = positions.at(-1) ?? ChessFen.initial();

	return ChessMoveGenerator.status(position, positions.slice(0, -1));
}

export function restoredState(snapshot: MatchSnapshot): MatchStoreProps {
	const start = ChessFen.isValid(snapshot.startFen)
		? ChessFen.parse(snapshot.startFen)
		: ChessFen.initial();
	const { replay, record } = replayRecord(start, snapshot.record);

	return {
		...buildInitialState(snapshot.playerColor, start),
		uuid: snapshot.uuid,
		positions: replay.positions,
		moves: replay.moves,
		record,
		explorations: snapshot.explorations,
		cursor: replay.cursor,
		opponentModel: snapshot.opponentModel,
		stockfishElo: normalizeElo(snapshot.stockfishElo),
		showAnalysis: snapshot.showAnalysis,
		orientation: snapshot.orientation,
		status: isEndedByAction(snapshot.status) ? snapshot.status : lineStatus(replay.positions),
		boardSeed: snapshot.boardSeed,
	};
}

function replayRecord(
	start: ChessPosition,
	record: readonly ChessEvent[],
): { readonly replay: ChessReplay; readonly record: readonly ChessEvent[] } {
	if (0 === record.length) {
		return { replay: { positions: [start], moves: [], cursor: 0 }, record };
	}

	const result = ChessRecord.replay(ChessFen.serialize(start), record);

	if ('failure' === result.kind) {
		return replayRecord(start, record.slice(0, Math.max(0, result.index)));
	}

	const { positions, moves, cursor } = result;

	return { replay: { positions, moves, cursor }, record };
}

export function snapshotOf(state: {
	readonly uuid: string | undefined;
	readonly positions: readonly ChessPosition[];
	readonly record: readonly ChessEvent[];
	readonly explorations: readonly ChessExploration[];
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
		playerColor: state.playerColor,
		opponentModel: state.opponentModel,
		stockfishElo: state.stockfishElo,
		showAnalysis: state.showAnalysis,
		orientation: state.orientation,
		status: state.status,
	};
}

export function isEndedByAction(status: MatchPhase): boolean {
	return ACTION_ENDINGS.includes(status);
}

export function normalizeElo(elo: number): StockfishElo {
	return STOCKFISH_ELO_LEVELS.find((level) => level === elo) ?? DEFAULT_ELO;
}
