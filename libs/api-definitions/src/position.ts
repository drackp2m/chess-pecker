import { z } from 'zod';

import { uciSchema } from './game';
import type { PersonRef } from './player';
import { syncBatchNodeSchema, syncDateSchema } from './sync';
import type { SyncNode } from './sync';
import { VISIBILITIES } from './visibility';
import type { Visibility } from './visibility';

export const MAX_POSITION_TITLE = 200;

export interface PositionFields {
	readonly fen: string;
	readonly title?: string;
	readonly sourceGameUuid?: string;
	readonly sourceAt?: number;
	readonly sourceMoves?: readonly string[];
	readonly visibility: Visibility | null;
}

export interface PushPositionNode<TDate = string> extends SyncNode<TDate>, PositionFields {
	readonly clientRef: string;
	readonly sourceVia?: string;
}

export interface PushPositionsRequest<TDate = string> {
	positions: PushPositionNode<TDate>[];
}

export const pushPositionNodeSchema = z.object({
	clientRef: z.uuid(),
	uuid: z.uuid().optional(),
	createdAt: syncDateSchema.optional(),
	updatedAt: syncDateSchema.optional(),
	fen: z.string().min(1).max(100),
	title: z.string().min(1).max(MAX_POSITION_TITLE).optional(),
	sourceGameUuid: z.uuid().optional(),
	sourceVia: z.uuid().optional(),
	sourceAt: z.number().int().nonnegative().max(0x7fff_ffff).optional(),
	sourceMoves: z.array(uciSchema).min(1).max(6_000).optional(),
	visibility: z.enum(VISIBILITIES).nullable(),
});

export type PushPositionNodeParsed = z.output<typeof pushPositionNodeSchema>;

export const pushPositionsRequestSchema = z.object({
	positions: z.array(syncBatchNodeSchema).min(1).max(200),
});

export type PushPositionsRequestParsed = z.output<typeof pushPositionsRequestSchema>;

export interface SyncPosition extends PositionFields {
	readonly uuid: string;
	readonly clientRef?: string;
	readonly createdAt: string;
	readonly updatedAt: string;
	readonly receivedAt: string;
}

export interface PositionDetail {
	readonly uuid: string;
	readonly createdAt: string;
	readonly fen: string;
	readonly title?: string;
	readonly owner: PersonRef;
}
