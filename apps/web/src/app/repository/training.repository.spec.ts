import { TestBed } from '@angular/core/testing';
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
import { beforeEach, describe, expect, it } from 'vitest';

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	CalibrationPuzzleRow,
	CalibrationRoundRow,
	CycleItemRow,
	TrainingCycleRow,
	TrainingGoalRow,
	TrainingPuzzleRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { TrainingRepository } from '@app/repository/training.repository';
import { SyncableRow, born, confirmed } from '@app/util/sync/local-record';

const TRAINING = 'training-1';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

const UPDATED = new Date('2026-08-18T09:00:00.000Z');

const SYNCED = new Date('2026-08-18T09:15:00.000Z');

function sealed<T extends SyncableRow>(row: T): T {
	return confirmed(born(row), SYNCED);
}

function training(uuid: string, over: Partial<TrainingRow> = {}): TrainingRow {
	return { uuid, status: 'running', createdAt: CREATED, updatedAt: UPDATED, ...over };
}

function goal(uuid: string, over: Partial<TrainingGoalRow> = {}): TrainingGoalRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		puzzlesPerDay: 10,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function round(uuid: string, over: Partial<CalibrationRoundRow> = {}): CalibrationRoundRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		index: 1,
		kind: 'exploration',
		rating: 1500,
		outcome: 'raise',
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function dealt(
	uuid: string,
	roundUuid: string,
	over: Partial<CalibrationPuzzleRow> = {},
): CalibrationPuzzleRow {
	return {
		uuid,
		roundUuid,
		lichessId: `L-${uuid}`,
		position: 0,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function exercise(uuid: string, over: Partial<TrainingPuzzleRow> = {}): TrainingPuzzleRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		lichessId: `L-${uuid}`,
		rating: 1500,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function pass(uuid: string, over: Partial<TrainingCycleRow> = {}): TrainingCycleRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		index: 1,
		status: 'running',
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function slot(
	uuid: string,
	cycleUuid: string,
	trainingPuzzleUuid: string,
	over: Partial<CycleItemRow> = {},
): CycleItemRow {
	return {
		uuid,
		cycleUuid,
		trainingPuzzleUuid,
		lichessId: `L-${trainingPuzzleUuid}`,
		position: 0,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function attempt(uuid: string, over: Partial<AttemptRow> = {}): AttemptRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		kind: 'cycle',
		puzzleUuid: 'puzzle-1',
		lichessId: 'L-1',
		durationMs: 4000,
		record: ['e2e4'],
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

function configure(): TrainingRepository {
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

	TestBed.resetTestingModule();
	TestBed.configureTestingModule({});

	return TestBed.inject(TrainingRepository);
}

describe('TrainingRepository.listPendingUuids', () => {
	let repository: TrainingRepository;

	beforeEach(async () => {
		repository = configure();

		await repository.upsert('training', sealed(training(TRAINING)));
	});

	it('lists nothing when every row is already up', async () => {
		await repository.upsert('trainingGoal', sealed(goal('goal-1')));
		await repository.upsert('trainingPuzzle', sealed(exercise('set-1')));

		await expect(repository.listPendingUuids()).resolves.toEqual([]);
	});

	it('names the training a waiting row hangs from', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		await expect(repository.listPendingUuids()).resolves.toEqual([TRAINING]);
	});

	it('reaches the training through the round a dealt puzzle hangs from', async () => {
		await repository.upsert('calibrationRound', sealed(round('round-1')));
		await repository.upsert('calibrationPuzzle', born(dealt('dealt-1', 'round-1')));

		await expect(repository.listPendingUuids()).resolves.toEqual([TRAINING]);
	});

	it('reaches the training through the pass a slot hangs from', async () => {
		await repository.upsert('cycle', sealed(pass('cycle-1')));
		await repository.upsert('cycleItem', born(slot('item-1', 'cycle-1', 'set-1')));

		await expect(repository.listPendingUuids()).resolves.toEqual([TRAINING]);
	});

	it('names a training once however many of its rows are waiting', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));
		await repository.upsert('trainingPuzzle', born(exercise('set-1')));
		await repository.upsert('attempt', born(attempt('attempt-1')));

		await expect(repository.listPendingUuids()).resolves.toEqual([TRAINING]);
	});
});
