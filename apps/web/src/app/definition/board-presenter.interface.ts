import { InjectionToken, Signal } from '@angular/core';
import {
	ChessMove,
	ChessMoveRecord,
	ChessPosition,
	PieceColor,
	PromotionPieceType,
	Square,
} from '@chesspecker/chess';

import { BoardTransition } from '@app/definition/board-animation.type';

export interface PendingPromotion {
	readonly from: Square;
	readonly to: Square;
}

/**
 * Everything the board needs to draw itself and report clicks. Both the match and the puzzle
 * trainer implement it, so the component never knows which is driving it.
 */
export interface BoardPresenter {
	readonly position: Signal<ChessPosition>;
	readonly orientation: Signal<PieceColor>;
	readonly playerColor: Signal<PieceColor>;
	readonly selected: Signal<Square | undefined>;
	readonly movesFromSelection: Signal<readonly ChessMove[]>;
	readonly history: Signal<readonly ChessMoveRecord[]>;
	readonly lastMove: Signal<ChessMove | undefined>;
	/** A refuted move, highlighted in red until it is taken back. */
	readonly mistake: Signal<ChessMove | undefined>;
	/**
	 * A move that is about to be played for you. The board lights up its origin
	 * first, so the piece that is going to move can be seen before it does.
	 */
	readonly announcedMove: Signal<ChessMove | undefined>;
	/**
	 * What the board just did and why. The animation policy decides whether it is
	 * worth a slide, so the stores stay out of that question entirely.
	 */
	readonly transition: Signal<BoardTransition | undefined>;
	readonly checkedSquare: Signal<Square | undefined>;
	readonly pendingPromotion: Signal<PendingPromotion | undefined>;
	/** Something is being played for you; the board shows a waiting cursor. */
	readonly isBusy: Signal<boolean>;
	/** The board refuses input entirely (game over, or nothing loaded). */
	readonly isLocked: Signal<boolean>;
	readonly upsideDownColor?: Signal<PieceColor | undefined>;
	readonly boardSeed?: Signal<number | undefined>;

	selectSquare(square: Square): void;
	completePromotion(piece: PromotionPieceType): void;
	cancelPromotion(): void;
}

export const BOARD_PRESENTER = new InjectionToken<BoardPresenter>('BOARD_PRESENTER');
