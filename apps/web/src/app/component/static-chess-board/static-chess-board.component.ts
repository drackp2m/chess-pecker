import { Component, computed, input } from '@angular/core';
import { ChessFen, ChessNotation, ChessSquare, SQUARE_COUNT } from '@chesspecker/chess';
import type { ChessMove, ChessPosition, Piece, PieceColor } from '@chesspecker/chess';

import { indexAtOrder } from '@app/component/chess-board/board-geometry';
import { ChessPieceComponent } from '@app/component/chess-piece/chess-piece.component';

interface StaticSquare {
	readonly piece: Piece | undefined;
	readonly isLight: boolean;
	readonly isFrom: boolean;
	readonly isTo: boolean;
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
	readonly label = input('Posición del ejercicio');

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

	readonly squares = computed<StaticSquare[]>(() => {
		const position = this.position();
		const move = this.move();
		const orientation = this.orientation();

		return Array.from({ length: SQUARE_COUNT }, (_unused, index) => {
			const square = ChessSquare.fromIndex(indexAtOrder(index, orientation));
			const squareIndex = ChessSquare.toIndex(square);

			return {
				piece: position?.board[squareIndex],
				isLight: ChessSquare.isLight(squareIndex),
				isFrom: square === move?.from,
				isTo: square === move?.to,
			};
		});
	});
}
