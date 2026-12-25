import { Signal, computed, inject } from '@angular/core';
import {
	ChessFen,
	ChessMove,
	ChessMoveGenerator,
	ChessMoveRecord,
	ChessPosition,
	ChessReplay,
	PieceColor,
} from '@chesspecker/chess';
import { StateSignals, signalStoreFeature, type, withComputed, withProps } from '@ngrx/signals';

import { MatchSnapshot } from '@app/definition/match.type';
import { MATCH_OPPONENT } from '@app/page/play/service/match-opponent';
import { isAwaitingAnswer } from '@app/page/play/store/match-record';
import {
	MatchStoreProps,
	isEndedByAction,
	positionAt,
	snapshotOf,
} from '@app/page/play/store/match-state';

type MatchState = StateSignals<MatchStoreProps> & {
	readonly isFaceToFace: boolean;
	readonly isRefereed: boolean;
	readonly isSpectator: boolean;
	readonly canPlay: () => boolean;
	readonly canUndoFrom: (back: number) => boolean;
};

interface MatchTurn {
	readonly isExploring: Signal<boolean>;
	readonly isLive: Signal<boolean>;
	readonly isPaused: Signal<boolean>;
	readonly isPlayerTurn: Signal<boolean>;
	readonly isFinished: Signal<boolean>;
	readonly hasPlayerMoved: Signal<boolean>;
	readonly isOpponentTurn: Signal<boolean>;
}

function isHuman(store: MatchState, color: PieceColor): boolean {
	return !store.isSpectator && (store.isFaceToFace || color === store.playerColor());
}

function replayComputed(store: MatchState) {
	const game = computed<ChessReplay>(() => ({
		positions: store.positions(),
		moves: store.moves(),
		cursor: store.cursor(),
	}));
	const replay = computed<ChessReplay>(() => store.exploration() ?? store.undo() ?? game());

	return {
		game,
		replay,
		position: computed(() => positionAt(replay())),
		history: computed(() => replay().moves.slice(0, replay().cursor)),
		livePosition: computed(() => store.positions().at(-1) ?? ChessFen.initial()),
		canStepBackward: computed(() => 0 < replay().cursor),
		canStepForward: computed(() => replay().cursor < replay().moves.length),
	};
}

function boardComputed(
	store: MatchState,
	position: Signal<ChessPosition>,
	history: Signal<readonly ChessMoveRecord[]>,
) {
	const legalMoves = computed(() => ChessMoveGenerator.legalMoves(position()));

	return {
		legalMoves,
		lastMove: computed(() => history().at(-1)),
		movesFromSelection: computed(() => {
			const selected = store.selected();

			return undefined === selected ? [] : legalMoves().filter((move) => selected === move.from);
		}),
		checkedSquare: computed(() => ChessMoveGenerator.checkedSquare(position())),
		fen: computed(() => ChessFen.serialize(position())),
	};
}

function turnComputed(store: MatchState, livePosition: Signal<ChessPosition>): MatchTurn {
	const isExploring = computed(() => undefined !== store.exploration());
	const isLive = computed(() => store.cursor() === store.moves().length);

	return {
		isExploring,
		isLive,
		isPaused: computed(() => store.isRefereed && isAwaitingAnswer(store.record())),
		isPlayerTurn: computed(
			() =>
				'playing' === store.status() &&
				isLive() &&
				!isExploring() &&
				isHuman(store, livePosition().turn),
		),
		isFinished: computed(() => 'playing' !== store.status()),
		hasPlayerMoved: computed(() => store.moves().some((move) => isHuman(store, move.color))),
		isOpponentTurn: computed(
			() =>
				!store.isSpectator && 'playing' === store.status() && !isHuman(store, livePosition().turn),
		),
	};
}

function moveComputed(store: MatchState, turn: MatchTurn, game: Signal<ChessReplay>) {
	const canUndo = computed(
		() =>
			'playing' === store.status() &&
			undefined === store.undo() &&
			store.canUndoFrom(store.moves().length - store.cursor()),
	);
	const canPlayHere = computed(
		() =>
			store.canPlay() &&
			!isEndedByAction(store.status()) &&
			!turn.isPaused() &&
			(turn.isLive() ? 'playing' === store.status() : !store.isRefereed || canUndo()) &&
			isHuman(store, positionAt(game()).turn),
	);
	const canMove = computed(() => turn.isExploring() || canPlayHere());

	return {
		canMove,
		isLocked: computed(
			() =>
				!canMove() &&
				(store.isSpectator ||
					!store.canPlay() ||
					turn.isPaused() ||
					!turn.isLive() ||
					'playing' !== store.status()),
		),
	};
}

function actionComputed(store: MatchState, turn: MatchTurn) {
	return {
		opponentColor: computed<PieceColor>(() =>
			'white' === store.playerColor() ? 'black' : 'white',
		),
		canResign: computed(
			() => !store.isSpectator && store.canPlay() && 'playing' === store.status(),
		),
		canOfferDraw: computed(
			() =>
				!store.isRefereed && turn.isPlayerTurn() && store.drawOfferedPly() !== store.moves().length,
		),
		isDrawDeclined: computed(
			() => 'playing' === store.status() && store.drawOfferedPly() === store.moves().length,
		),
		canStartOver: computed(
			() => turn.isFinished() || (!store.isRefereed && !turn.hasPlayerMoved()),
		),
		isBoardFlipped: computed(() => store.orientation() !== store.playerColor()),
	};
}

function presenterComputed(store: MatchState, turn: MatchTurn) {
	return {
		mistake: computed<ChessMove | undefined>(() => undefined),
		announcedMove: computed(() =>
			turn.isExploring() || !turn.isLive() ? undefined : store.announced(),
		),
		isBusy: computed(() => !turn.isExploring() && store.isOpponentThinking()),
		upsideDownColor: computed<PieceColor | undefined>(() => {
			if (!store.isFaceToFace) {
				return undefined;
			}

			return 'white' === store.orientation() ? 'black' : 'white';
		}),
	};
}

function matchComputed(store: MatchState) {
	const replay = replayComputed(store);
	const turn = turnComputed(store, replay.livePosition);

	return {
		...replay,
		...boardComputed(store, replay.position, replay.history),
		...turn,
		...moveComputed(store, turn, replay.game),
		...actionComputed(store, turn),
		...presenterComputed(store, turn),
		snapshot: computed<MatchSnapshot>(() =>
			snapshotOf({
				uuid: store.uuid(),
				positions: store.positions(),
				record: store.record(),
				explorations: store.explorations(),
				playerColor: store.playerColor(),
				opponentModel: store.opponentModel(),
				stockfishElo: store.stockfishElo(),
				showAnalysis: store.showAnalysis(),
				orientation: store.orientation(),
				status: store.status(),
			}),
		),
	};
}

export function withMatchComputed() {
	return signalStoreFeature(
		{ state: type<MatchStoreProps>() },
		withProps((store) => {
			const opponent = inject(MATCH_OPPONENT);
			const { kind } = opponent;

			return {
				isFaceToFace: 'local' === kind,
				isRefereed: 'friend' === kind,
				isSpectator: 'spectator' === kind,
				canPlay: () => opponent.canPlay?.() ?? true,
				canUndoFrom: (back: number) => opponent.canUndo?.(store.playerColor(), back) ?? false,
			};
		}),
		withComputed(matchComputed),
	);
}
