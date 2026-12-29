import { Component, computed, input } from '@angular/core';
import { BOARD_SIZE, ChessFen, ChessNotation, ChessSquare, SQUARE_COUNT } from '@chesspecker/chess';
import type { ChessMove, ChessPosition, PieceColor, PieceType } from '@chesspecker/chess';

import { indexAtOrder } from '@app/component/chess-board/board-geometry';
import { ChessPieceComponent } from '@app/component/chess-piece/chess-piece.component';

interface StaticPiece {
	readonly area: string;
	readonly type: PieceType;
	readonly color: PieceColor;
}

interface StaticMark {
	readonly area: string;
	readonly isLight: boolean;
}

interface StaticSquare {
	readonly area: string;
	readonly index: number;
	readonly isMoved: boolean;
}

@Component({
	selector: 'app-static-chess-board',
	templateUrl: './static-chess-board.component.html',
	styleUrl: './static-chess-board.component.scss',
	imports: [ChessPieceComponent],
})
export class StaticChessBoardComponent {
	readonly fen = input.required<string>();
	readonly firstMove = input<string>();
	readonly side = input<'turn' | 'rival'>('rival');
	readonly label = input.required<string>();

	readonly position = computed<ChessPosition | undefined>(() => {
		try {
			return ChessFen.parse(this.fen());
		} catch {
			return undefined;
		}
	});

	readonly move = computed<ChessMove | undefined>(() => {
		const position = this.position();
		const firstMove = this.firstMove();

		return undefined === position || undefined === firstMove
			? undefined
			: ChessNotation.parse(position, firstMove);
	});

	readonly orientation = computed<PieceColor>(() => {
		const turn = this.position()?.turn ?? 'white';

		if ('turn' === this.side()) {
			return turn;
		}

		return 'white' === turn ? 'black' : 'white';
	});

	readonly pieces = computed<StaticPiece[]>(() => {
		const board = this.position()?.board;

		return this.squares().flatMap(({ area, index }) => {
			const piece = board?.[index];

			return undefined === piece ? [] : [{ area, type: piece.type, color: piece.color }];
		});
	});

	readonly marks = computed<StaticMark[]>(() =>
		this.squares()
			.filter(({ isMoved }) => isMoved)
			.map(({ area, index }) => ({ area, isLight: ChessSquare.isLight(index) })),
	);

	private readonly squares = computed<StaticSquare[]>(() => {
		const move = this.move();
		const orientation = this.orientation();

		return Array.from({ length: SQUARE_COUNT }, (_unused, order) => {
			const square = ChessSquare.fromIndex(indexAtOrder(order, orientation));

			return {
				area: areaAtOrder(order),
				index: ChessSquare.toIndex(square),
				isMoved: square === move?.from || square === move?.to,
			};
		});
	});
}

function areaAtOrder(order: number): string {
	const row = Math.floor(order / BOARD_SIZE) + 1;
	const column = (order % BOARD_SIZE) + 1;

	return `${row.toString()} / ${column.toString()}`;
}
