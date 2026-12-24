import type { ChessEvent, ChessExploration } from '@chesspecker/chess';
import { z } from 'zod';

import type { ApiPuzzle } from './puzzle';
import { puzzleAttemptRecordSchema } from './training';
import type {
	CalibrationRoundKind,
	CalibrationRoundOutcome,
	PuzzleAttemptClosure,
	TrainingCycleStatus,
	TrainingFinishedReason,
	TrainingStatus,
} from './training';

export interface SyncTimestamps<TDate = string> {
	createdAt?: TDate | undefined;
	updatedAt?: TDate | undefined;
}

const syncTimestampsSchema = z.object({
	createdAt: z.iso
		.datetime()
		.transform((value) => new Date(value))
		.optional(),
	updatedAt: z.iso
		.datetime()
		.transform((value) => new Date(value))
		.optional(),
});

export const syncDateSchema = z.iso.datetime().transform((value) => new Date(value));

const syncNodeSchema = syncTimestampsSchema.extend({
	clientRef: z.uuid().optional(),
	uuid: z.uuid().optional(),
});

export type SyncNodeParsed = z.output<typeof syncNodeSchema>;

/** The five tables that sync, under the name they carry on both sides. */
export type SyncEntity = 'training' | 'trainingGoal' | 'calibrationRound' | 'cycle' | 'attempt';

/**
 * How a row is named in a push. `clientRef` is the uuid it was born with and the retry key;
 * `uuid` only appears once a row is up, since the server always issues primary keys.
 */
export interface SyncNode<TDate = string> extends SyncTimestamps<TDate> {
	clientRef?: string;
	uuid?: string;
}

export interface PushTrainingRequest<TDate = string> {
	training: PushTrainingNode<TDate>;
}

export interface PushTrainingNode<TDate = string> extends SyncNode<TDate> {
	status: TrainingStatus;
	finishedReason?: TrainingFinishedReason;
	finishedAt?: TDate;
	set?: string[];
	goals: PushGoalNode<TDate>[];
	rounds: PushCalibrationRoundNode<TDate>[];
	cycles: PushCycleNode<TDate>[];
}

const pushGoalNodeSchema = syncNodeSchema.extend({
	puzzlesPerDay: z.number().int().min(1).optional(),
	endDate: z.iso
		.datetime()
		.transform((value) => new Date(value))
		.optional(),
});

export type PushGoalNodeParsed = z.output<typeof pushGoalNodeSchema>;

const lichessIdSchema = z.string().min(1);

const lichessIdListSchema = z.array(lichessIdSchema).min(1);

const pushAttemptNodeSchema = syncNodeSchema.extend({
	lichessId: lichessIdSchema,
	ordinal: z.number().int().nonnegative(),
	...puzzleAttemptRecordSchema.shape,
});

export type PushAttemptNodeParsed = z.output<typeof pushAttemptNodeSchema>;

const pushCalibrationRoundNodeSchema = syncNodeSchema.extend({
	index: z.number().int().min(1),
	kind: z.enum(['exploration', 'refine']),
	rating: z.number().int().nonnegative(),
	outcome: z.enum(['pending', 'raise', 'lower', 'accept']),
	dealt: lichessIdListSchema.optional(),
	attempts: z.array(pushAttemptNodeSchema),
});

export type PushCalibrationRoundNodeParsed = z.output<typeof pushCalibrationRoundNodeSchema>;

const pushCycleNodeSchema = syncNodeSchema.extend({
	index: z.number().int().min(1),
	status: z.enum(['running', 'finished', 'cancelled']),
	order: lichessIdListSchema.optional(),
	attempts: z.array(pushAttemptNodeSchema),
});

export type PushCycleNodeParsed = z.output<typeof pushCycleNodeSchema>;

export const pushTrainingNodeSchema = syncNodeSchema.extend({
	status: z.enum(['calibrating', 'planning', 'running', 'finished', 'cancelled']),
	finishedReason: z.enum(['completed', 'plateau', 'max-cycles', 'cancelled']).optional(),
	finishedAt: z.iso
		.datetime()
		.transform((value) => new Date(value))
		.optional(),
	set: lichessIdListSchema.optional(),
	goals: z.array(pushGoalNodeSchema),
	rounds: z.array(pushCalibrationRoundNodeSchema),
	cycles: z.array(pushCycleNodeSchema),
});

export type PushTrainingNodeParsed = z.output<typeof pushTrainingNodeSchema>;

export const pushTrainingRequestSchema = z.object({
	training: pushTrainingNodeSchema,
});

export type PushTrainingRequestParsed = z.output<typeof pushTrainingRequestSchema>;

export interface PushGoalNode<TDate = string> extends SyncNode<TDate> {
	puzzlesPerDay?: number;
	endDate?: TDate;
}

export interface PushCalibrationRoundNode<TDate = string> extends SyncNode<TDate> {
	index: number;
	kind: CalibrationRoundKind;
	rating: number;
	outcome: CalibrationRoundOutcome;
	dealt?: string[];
	attempts: PushAttemptNode<TDate>[];
}

export interface PushCycleNode<TDate = string> extends SyncNode<TDate> {
	index: number;
	status: TrainingCycleStatus;
	order?: string[];
	attempts: PushAttemptNode<TDate>[];
}

/**
 * An attempt does not say what kind it is: where it hangs does, which is exactly what the
 * table's `check` demands.
 */
export interface PushAttemptNode<TDate = string> extends SyncNode<TDate> {
	lichessId: string;
	ordinal: number;
	durationMs: number;
	solved: boolean;
	closure: PuzzleAttemptClosure;
	hintUsed: boolean;
	mistakeCount: number;
	record: ChessEvent[];
	explorations: ChessExploration[];
}

export interface GetSyncTrainingTreeRequest<TDate = string> {
	since?: TDate;
}

export const getSyncTrainingTreeRequestSchema = z.object({
	since: z.iso
		.datetime()
		.transform((value) => new Date(value))
		.optional(),
});

export interface SyncTreeRow<TDate = string> {
	readonly uuid: string;
	readonly clientRef?: string;
	readonly createdAt: TDate;
	readonly updatedAt: TDate;
	readonly receivedAt: TDate;
}

export interface SyncTrainingTree<TDate = string> {
	readonly training: SyncTreeTrainingNode<TDate>;
	readonly goals: readonly SyncTreeGoalNode<TDate>[];
	readonly rounds: readonly SyncTreeRoundNode<TDate>[];
	readonly cycles: readonly SyncTreeCycleNode<TDate>[];
	readonly puzzles: readonly ApiPuzzle[];
}

export interface SyncTreeTrainingNode<TDate = string> extends SyncTreeRow<TDate> {
	readonly status: TrainingStatus;
	readonly finishedReason?: TrainingFinishedReason;
	readonly finishedAt?: TDate;
	readonly set?: readonly string[];
}

export interface SyncTreeGoalNode<TDate = string> extends SyncTreeRow<TDate> {
	readonly puzzlesPerDay?: number;
	readonly endDate?: string;
}

export interface SyncTreeRoundNode<TDate = string> extends SyncTreeRow<TDate> {
	readonly index: number;
	readonly kind: CalibrationRoundKind;
	readonly rating: number;
	readonly outcome: CalibrationRoundOutcome;
	readonly dealt?: readonly string[];
}

export interface SyncTreeCycleNode<TDate = string> extends SyncTreeRow<TDate> {
	readonly index: number;
	readonly status: TrainingCycleStatus;
	readonly order?: readonly string[];
}

export interface SyncEntitySummary {
	/** The user's `MAX(received_at)` in that table, or `null` with not a single row. */
	readonly cursor: string | null;
	/** Because a `MAX` cannot see deletions: matching stamp and count means current. */
	readonly count: number;
}

/**
 * What is on the other side, in one question: what decides whether there is anything to pull
 * without asking table by table or training by training.
 */
export interface SyncSummary {
	readonly serverTime: string;
	/** The model the server runs. An older client pulls, but never pushes. */
	readonly schemaVersion: number;
	readonly entities: Record<SyncEntity, SyncEntitySummary>;
	/** `puzzle` belongs to nobody: it is a global catalogue and has its own shape. */
	readonly catalog: SyncCatalogSummary;
	/**
	 * The challenges the caller sent. They are not a tree table and never travel upwards —
	 * the API owns them — but the device keeps a copy to answer what it has already shared
	 * without asking, and this is what tells it whether that copy has fallen behind.
	 */
	readonly shares: SyncEntitySummary;
	readonly games: SyncEntitySummary;
	readonly friendGames: SyncEntitySummary;
	readonly positions: SyncEntitySummary;
}

export interface SyncCatalogSummary {
	/** The catalogue's `MAX(updated_at)`. It moves on a re-import even when the total does not. */
	readonly version: string;
	readonly total: number;
}

/** A row the server will never accept. The client marks it and stops retrying. */
export interface SyncRejection {
	readonly clientRef: string;
	readonly entity: SyncEntity;
	readonly reason: string;
}

export const SYNC_CLASH_REASON = 'another device uploaded first';

export interface SyncClash {
	readonly entity: SyncEntity;
	readonly clientRef?: string;
}

export interface SyncClashResponse {
	readonly message: typeof SYNC_CLASH_REASON;
	readonly statusCode: 409;
	readonly clash: SyncClash;
}

export const syncBatchNodeSchema = z.looseObject({ clientRef: z.uuid() });

export type SyncBatchNodeParsed = z.output<typeof syncBatchNodeSchema>;

export interface SyncBatchRejection {
	readonly clientRef: string;
	readonly reason: string;
}

export interface PushBatchResult {
	readonly receivedAt: string;
	readonly uuids: Readonly<Record<string, string>>;
	readonly rejected: readonly SyncBatchRejection[];
}

export interface SyncPageRequest<TDate = string> {
	since?: TDate;
	after?: string;
	limit?: number;
}

export const syncPageRequestSchema = z.object({
	since: z.coerce.date().optional(),
	after: z.uuid().optional(),
	limit: z.coerce.number().int().min(1).max(200).optional(),
});

export type SyncPageRequestParsed = z.output<typeof syncPageRequestSchema>;

export const SYNC_SCHEMA_VERSION = 3;

export const SYNC_SCHEMA_HEADER = 'X-Sync-Schema';

export interface PushTrainingResult {
	/**
	 * The server clock everything in this push came in under. The client moves its cursor to
	 * it, so the next pull does not fetch back what it just sent.
	 */
	readonly receivedAt: string;
	/** Per entity, `clientRef` → final uuid: what the client rekeys its rows with. */
	readonly uuids: Record<SyncEntity, Record<string, string>>;
	readonly rejected: readonly SyncRejection[];
}
