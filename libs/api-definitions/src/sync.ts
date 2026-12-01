import { z } from 'zod';

import type { ApiPuzzle } from './puzzle';
import { puzzleAttemptRecordSchema } from './training';
import type {
	CalibrationRoundKind,
	CalibrationRoundOutcome,
	FreePlayRun,
	PuzzleAttemptClosure,
	PuzzleEvent,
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

const syncNodeSchema = syncTimestampsSchema.extend({
	clientRef: z.uuid().optional(),
	uuid: z.uuid().optional(),
});

export type SyncNodeParsed = z.output<typeof syncNodeSchema>;

/** The eight tables that sync, under the name they carry on both sides. */
export type SyncEntity =
	| 'training'
	| 'trainingGoal'
	| 'calibrationRound'
	| 'calibrationPuzzle'
	| 'trainingPuzzle'
	| 'cycle'
	| 'cycleItem'
	| 'attempt';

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
	goals: PushGoalNode<TDate>[];
	rounds: PushCalibrationRoundNode<TDate>[];
	puzzles: PushTrainingPuzzleNode<TDate>[];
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

const pushAttemptNodeSchema = syncNodeSchema.extend({
	lichessId: z.string().min(1),
	...puzzleAttemptRecordSchema.shape,
});

export type PushAttemptNodeParsed = z.output<typeof pushAttemptNodeSchema>;

const pushCalibrationPuzzleNodeSchema = syncNodeSchema.extend({
	lichessId: z.string().min(1),
	position: z.number().int().nonnegative(),
});

export type PushCalibrationPuzzleNodeParsed = z.output<typeof pushCalibrationPuzzleNodeSchema>;

const pushTrainingPuzzleNodeSchema = syncNodeSchema.extend({
	lichessId: z.string().min(1),
});

export type PushTrainingPuzzleNodeParsed = z.output<typeof pushTrainingPuzzleNodeSchema>;

const pushCycleItemNodeSchema = syncNodeSchema.extend({
	trainingPuzzleRef: z.uuid(),
	position: z.number().int().nonnegative(),
	attempts: z.array(pushAttemptNodeSchema),
});

export type PushCycleItemNodeParsed = z.output<typeof pushCycleItemNodeSchema>;

const pushCalibrationRoundNodeSchema = syncNodeSchema.extend({
	index: z.number().int().min(1),
	kind: z.enum(['exploration', 'refine']),
	rating: z.number().int().nonnegative(),
	outcome: z.enum(['pending', 'raise', 'lower', 'accept']),
	puzzles: z.array(pushCalibrationPuzzleNodeSchema),
	attempts: z.array(pushAttemptNodeSchema),
});

export type PushCalibrationRoundNodeParsed = z.output<typeof pushCalibrationRoundNodeSchema>;

const pushCycleNodeSchema = syncNodeSchema.extend({
	index: z.number().int().min(1),
	status: z.enum(['running', 'finished', 'cancelled']),
	itemCount: z.number().int().min(1),
	items: z.array(pushCycleItemNodeSchema),
});

export type PushCycleNodeParsed = z.output<typeof pushCycleNodeSchema>;

export const pushTrainingNodeSchema = syncNodeSchema.extend({
	status: z.enum(['calibrating', 'planning', 'running', 'finished', 'cancelled']),
	finishedReason: z.enum(['completed', 'plateau', 'max-cycles', 'cancelled']).optional(),
	finishedAt: z.iso
		.datetime()
		.transform((value) => new Date(value))
		.optional(),
	goals: z.array(pushGoalNodeSchema),
	rounds: z.array(pushCalibrationRoundNodeSchema),
	puzzles: z.array(pushTrainingPuzzleNodeSchema),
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
	puzzles: PushCalibrationPuzzleNode<TDate>[];
	attempts: PushAttemptNode<TDate>[];
}

export interface PushCalibrationPuzzleNode<TDate = string> extends SyncNode<TDate> {
	lichessId: string;
	position: number;
}

export interface PushTrainingPuzzleNode<TDate = string> extends SyncNode<TDate> {
	lichessId: string;
}

export interface PushCycleNode<TDate = string> extends SyncNode<TDate> {
	index: number;
	status: TrainingCycleStatus;
	itemCount: number;
	items: PushCycleItemNode<TDate>[];
}

export interface PushCycleItemNode<TDate = string> extends SyncNode<TDate> {
	/** The `clientRef` of the set exercise it points at, or its uuid once that is up. */
	trainingPuzzleRef: string;
	position: number;
	attempts: PushAttemptNode<TDate>[];
}

/**
 * An attempt does not say what kind it is: where it hangs does, which is exactly what the
 * table's `check` demands.
 */
export interface PushAttemptNode<TDate = string> extends SyncNode<TDate> {
	lichessId: string;
	durationMs: number;
	solved: boolean;
	closure: PuzzleAttemptClosure;
	hintUsed: boolean;
	mistakeCount: number;
	record: PuzzleEvent[];
	freePlayRuns: FreePlayRun[];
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
	readonly set: readonly SyncTreeSetNode<TDate>[];
	readonly cycles: readonly SyncTreeCycleNode<TDate>[];
	readonly puzzles: readonly ApiPuzzle[];
}

export interface SyncTreeTrainingNode<TDate = string> extends SyncTreeRow<TDate> {
	readonly status: TrainingStatus;
	readonly finishedReason?: TrainingFinishedReason;
	readonly finishedAt?: TDate;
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
	readonly puzzles: readonly SyncTreeDealtNode<TDate>[];
}

export interface SyncTreeDealtNode<TDate = string> extends SyncTreeRow<TDate> {
	readonly lichessId: string;
	readonly position: number;
}

export interface SyncTreeSetNode<TDate = string> extends SyncTreeRow<TDate> {
	readonly lichessId: string;
}

export interface SyncTreeCycleNode<TDate = string> extends SyncTreeRow<TDate> {
	readonly index: number;
	readonly status: TrainingCycleStatus;
	readonly itemCount: number;
	readonly items: readonly SyncTreeItemNode<TDate>[];
}

export interface SyncTreeItemNode<TDate = string> extends SyncTreeRow<TDate> {
	readonly trainingPuzzleUuid: string;
	readonly lichessId: string;
	readonly position: number;
}

export interface SyncEntitySummary {
	/** The user's `MAX(received_at)` in that table, or `null` with not a single row. */
	readonly cursor: string | null;
	/** Because a `MAX` cannot see deletions: matching stamp and count means current. */
	readonly count: number;
}

/**
 * A cycle the server holds fewer slots for than the device declared it has. It is a cycle
 * that never made it up whole, and neither side may close it or move past it.
 */
export interface SyncPartialCycle {
	readonly uuid: string;
	readonly trainingUuid: string;
	readonly index: number;
	/** How many slots the cycle was declared to have, by whoever generated it. */
	readonly itemCount: number;
	/** How many made it up here. Always below `itemCount`. */
	readonly storedItems: number;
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
	/** Empty in the ordinary case: a truncated upload is what puts anything in here. */
	readonly partialCycles: readonly SyncPartialCycle[];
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

export const SYNC_SCHEMA_VERSION = 1;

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
