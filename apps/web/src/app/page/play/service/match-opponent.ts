import { InjectionToken } from '@angular/core';
import { ChessMoveRecord, ChessPosition, PieceColor } from '@chesspecker/chess';

import { GameKind, MatchSnapshot } from '@app/definition/match.type';

export type MatchOpponentKind = GameKind | 'spectator';

export interface OpponentTurn {
	readonly start: ChessPosition;
	readonly moves: readonly ChessMoveRecord[];
	readonly position: ChessPosition;
	readonly orientation: PieceColor;
}

export interface MatchOpponent {
	readonly kind: MatchOpponentKind;
	readonly allowsAssistance: boolean;

	start?(game: MatchSnapshot): void;
	reply(turn: OpponentTurn): Promise<string | undefined>;
	offerDraw(turn: OpponentTurn): Promise<boolean>;
	resign?(): void;
	dispose?(): void;
}

export const MATCH_OPPONENT = new InjectionToken<MatchOpponent>('MATCH_OPPONENT');
