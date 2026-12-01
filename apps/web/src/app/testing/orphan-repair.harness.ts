import {
	IDBCursor,
	IDBDatabase,
	IDBFactory,
	IDBIndex,
	IDBKeyRange,
	IDBObjectStore,
	IDBRequest,
	IDBTransaction,
} from 'fake-indexeddb';

import { AttemptDraftRow } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	CalibrationPuzzleRow,
	CalibrationRoundRow,
	TrainingCycleRow,
	TrainingGoalRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { SyncableRow, confirmed } from '@app/util/sync/local-record';

export const TRAINING = 'training-1';

export const ROUND = 'round-1';

export const CYCLE = 'cycle-1';

export const CREATED = new Date('2026-08-01T09:00:00.000Z');

export const UPDATED = new Date('2026-08-18T09:00:00.000Z');

export const SYNCED = new Date('2026-08-18T09:30:00.000Z');

export function server(uuid: string): string {
	return `server-${uuid}`;
}

export function upstream<T extends SyncableRow>(row: T): T {
	return confirmed<T>({ ...row, uuid: server(row.uuid), clientRef: row.uuid }, SYNCED);
}

export function training(): TrainingRow {
	return upstream<TrainingRow>({
		uuid: TRAINING,
		status: 'running',
		set: ['L1'],
		createdAt: CREATED,
		updatedAt: UPDATED,
	});
}

export function goal(uuid: string, trainingUuid: string): TrainingGoalRow {
	return { uuid, trainingUuid, puzzlesPerDay: 10, createdAt: CREATED, updatedAt: UPDATED };
}

export function round(uuid: string, trainingUuid: string): CalibrationRoundRow {
	return {
		uuid,
		trainingUuid,
		index: 5,
		kind: 'refine',
		rating: 1500,
		outcome: 'pending',
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

export function dealt(uuid: string, roundUuid: string): CalibrationPuzzleRow {
	return { uuid, roundUuid, lichessId: 'L1', position: 0, createdAt: CREATED, updatedAt: UPDATED };
}

export function pass(uuid: string, trainingUuid: string): TrainingCycleRow {
	return {
		uuid,
		trainingUuid,
		index: 1,
		status: 'running',
		order: ['L1'],
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

export function inCycle(cycleUuid: string): Pick<AttemptRow, 'cycleUuid' | 'position'> {
	return { cycleUuid, position: 0 };
}

export function slotOf(cycleUuid: string): string {
	return `${cycleUuid}/0`;
}

export function attempt(uuid: string, over: Partial<AttemptRow> = {}): AttemptRow {
	return {
		uuid,
		trainingUuid: server(TRAINING),
		kind: 'cycle',
		puzzleUuid: 'puzzle-L1',
		lichessId: 'L1',
		durationMs: 4000,
		record: ['d1d8'],
		freePlayRuns: [],
		solved: true,
		closure: 'found',
		hintUsed: false,
		mistakeCount: 0,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

export function draft(slotId: string, over: Partial<AttemptDraftRow> = {}): AttemptDraftRow {
	return {
		slotId,
		uuid: 'draft-attempt',
		trainingUuid: server(TRAINING),
		kind: 'cycle',
		puzzleUuid: 'puzzle-L1',
		lichessId: 'L1',
		durationMs: 1200,
		record: ['d1d8'],
		freePlayRuns: [],
		hintUsed: false,
		mistakeCount: 0,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

export async function seedRound(repository: LocalDataRepository): Promise<void> {
	await repository.upsert('training', training());
	await repository.upsert('calibrationRound', upstream(round(ROUND, server(TRAINING))));
	await repository.upsert('calibrationPuzzle', upstream(dealt('dealt-1', server(ROUND))));
}

export async function seedCycle(repository: LocalDataRepository): Promise<void> {
	await repository.upsert('training', training());
	await repository.upsert('cycle', upstream(pass(CYCLE, server(TRAINING))));
}

export function installIndexedDb(): void {
	Object.assign(globalThis, {
		indexedDB: new IDBFactory(),
		IDBCursor,
		IDBDatabase,
		IDBIndex,
		IDBKeyRange,
		IDBObjectStore,
		IDBRequest,
		IDBTransaction,
	});
}
