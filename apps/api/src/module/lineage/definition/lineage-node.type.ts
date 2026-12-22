import type { Game } from '../../game/game.entity';
import type { Position } from '../../position/position.entity';

export interface GameLineageNode {
	readonly entity: 'game';
	readonly row: Game;
}

export interface PositionLineageNode {
	readonly entity: 'position';
	readonly row: Position;
}

export type LineageNode = GameLineageNode | PositionLineageNode;
