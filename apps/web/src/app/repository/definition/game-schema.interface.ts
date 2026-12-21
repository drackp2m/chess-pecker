import type { GameEvent, GameExploration, GameTimeControl } from '@chesspecker/api-definitions';
import { PieceColor } from '@chesspecker/chess';
import { DBSchema } from 'idb';

import {
	GameResult,
	GameTermination,
	MatchOpponentModel,
	StoredGameKind,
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
			readonly termination: GameTermination | null;
	  };

export type GameRow = LocalRecord &
	GameOutcome & {
		readonly uuid: string;
		readonly kind: StoredGameKind;
		readonly startFen: string;
		readonly startPositionUuid?: string;
		readonly record?: readonly GameEvent[];
		readonly explorations?: readonly GameExploration[];
		readonly moves: readonly string[];
		readonly playerColor: PieceColor;
		readonly orientation: PieceColor;
		readonly showAnalysis: boolean | undefined;
		readonly opponentModel?: MatchOpponentModel;
		readonly stockfishElo?: number;
		readonly whiteLabel?: string;
		readonly blackLabel?: string;
		readonly clocks?: readonly number[];
		readonly timeControl?: GameTimeControl;
		readonly boardSeed?: number;
		readonly headers?: Readonly<Record<string, string>>;
		readonly importKey?: string;
	};

export interface GameSchema extends DBSchema {
	game: {
		key: string;
		value: GameRow;
		indexes: { clientRef: string; pendingSince: Date; rejectedAt: Date };
	};
}

export interface GameSchemaV30 extends DBSchema {
	game: {
		key: string;
		value: GameRow;
	};
}
