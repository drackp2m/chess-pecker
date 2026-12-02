import { DBSchema } from 'idb';

import { PieceColor } from '@app/definition/chess.type';
import {
	GameKind,
	GameResult,
	GameTermination,
	MatchOpponentModel,
} from '@app/definition/match.type';
import { LocalRecord } from '@app/repository/definition/local-record.interface';

export type GameOutcome =
	| {
			readonly status: 'playing';
			readonly result: null;
			readonly termination: null;
	  }
	| {
			readonly status: 'over';
			readonly result: GameResult;
			readonly termination: GameTermination;
	  };

export type GameRow = LocalRecord &
	GameOutcome & {
		readonly uuid: string;
		readonly kind: GameKind;
		readonly startFen: string;
		readonly moves: readonly string[];
		readonly playerColor: PieceColor;
		readonly orientation: PieceColor;
		readonly showAnalysis: boolean | undefined;
		readonly opponentModel: MatchOpponentModel;
		readonly stockfishElo: number;
	};

export interface GameSchema extends DBSchema {
	game: {
		key: string;
		value: GameRow;
	};
}
