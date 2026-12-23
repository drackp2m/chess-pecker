import type {
	GameKind,
	GameOpponentModel,
	GameResult,
	GameStatus,
	LineageEntity,
	PersonRef,
	PlayerRef,
} from '@chesspecker/api-definitions';

export interface SelfRef {
	readonly kind: 'self';
}

export type PersonView = PersonRef | SelfRef;

export type PlayerView = PlayerRef | SelfRef;

export interface LineageRef {
	readonly entity: LineageEntity;
	readonly uuid: string;
	readonly via?: string;
}

export interface GameView {
	readonly entity: 'game';
	readonly uuid: string;
	readonly via?: string;
	readonly createdAt: Date;
	readonly kind: GameKind;
	readonly white: PlayerView;
	readonly black: PlayerView;
	readonly status: GameStatus;
	readonly result: GameResult | null;
	readonly moveCount: number;
	readonly opponentModel?: GameOpponentModel;
	readonly stockfishElo?: number;
}

export interface PositionView {
	readonly entity: 'position';
	readonly uuid: string;
	readonly via?: string;
	readonly createdAt: Date;
	readonly title?: string;
	readonly fen: string;
	readonly owner: PersonView;
	readonly isLinked: boolean;
	readonly isExplored: boolean;
}

export type LineageStep = GameView | PositionView;

export interface LineagePath {
	readonly steps: readonly LineageStep[];
	readonly isCut: boolean;
	readonly hasMore: boolean;
}
