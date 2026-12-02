import { Injectable, inject } from '@angular/core';

import { MatchOpponentModel, MatchSnapshot } from '@app/definition/match.type';
import { ChessOpponentService } from '@app/page/match/service/chess-opponent.service';
import { acceptsDraw } from '@app/page/match/service/draw-offer';
import { MatchOpponent, OpponentTurn } from '@app/page/match/service/match-opponent';
import { StockfishOpponentService } from '@app/page/match/service/stockfish-opponent.service';
import type { StockfishElo } from '@app/page/match/service/stockfish-opponent.service';
import { DEFAULT_ELO, normalizeElo } from '@app/page/match/store/match-state';

@Injectable()
export class EngineOpponent implements MatchOpponent {
	readonly kind = 'engine';

	readonly allowsAssistance = true;

	private readonly legacy = inject(ChessOpponentService);

	private readonly stockfish = inject(StockfishOpponentService);

	private model: MatchOpponentModel = 'legacy';

	private elo: StockfishElo = DEFAULT_ELO;

	start(game: MatchSnapshot): void {
		this.model = game.opponentModel;
		this.elo = normalizeElo(game.stockfishElo);
		this.stockfish.newGame();
	}

	reply(turn: OpponentTurn): Promise<string | undefined> {
		if ('stockfish' !== this.model) {
			return Promise.resolve(this.legacy.chooseNotation(turn.position));
		}

		return this.stockfish.chooseNotation(
			{ start: turn.start, moves: turn.moves },
			turn.position,
			this.elo,
		);
	}

	offerDraw(turn: OpponentTurn): Promise<boolean> {
		const machine = 'white' === turn.position.turn ? 'black' : 'white';

		return Promise.resolve(acceptsDraw(turn.position, machine, turn.moves.length));
	}

	resign(): void {
		this.stockfish.newGame();
	}

	dispose(): void {
		this.stockfish.newGame();
	}
}
