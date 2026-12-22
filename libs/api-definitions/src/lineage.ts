import { z } from 'zod';

import type { GameDetail } from './game';
import type { PositionDetail } from './position';

export interface GameLineageLink {
	readonly entity: 'game';
	readonly game: GameDetail;
}

export interface PositionLineageLink {
	readonly entity: 'position';
	readonly position: PositionDetail;
	readonly sourceAt?: number;
	readonly sourceMoves?: readonly string[];
}

export type LineageLink = GameLineageLink | PositionLineageLink;

export type LineageEntity = LineageLink['entity'];

export interface Lineage {
	readonly links: readonly LineageLink[];
	readonly hasMore: boolean;
}

export interface ViaRequest {
	via?: string;
}

export const viaRequestSchema = z.object({
	via: z.uuid().optional(),
});

export type ViaRequestParsed = z.output<typeof viaRequestSchema>;
