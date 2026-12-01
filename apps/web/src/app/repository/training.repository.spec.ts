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
	TrainingCycleRow,
	TrainingGoalRow,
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

function pass(uuid: string, over: Partial<TrainingCycleRow> = {}): TrainingCycleRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		index: 1,
		status: 'running',
		order: ['L-1'],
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
		await repository.upsert('cycle', sealed(pass('cycle-1')));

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

	it('names the training of a waiting attempt in a pass already up', async () => {
		await repository.upsert('cycle', sealed(pass('cycle-1')));
		await repository.upsert(
			'attempt',
			born(attempt('attempt-1', { cycleUuid: 'cycle-1', position: 0 })),
		);

		await expect(repository.listPendingUuids()).resolves.toEqual([TRAINING]);
	});

	it('names a training once however many of its rows are waiting', async () => {
		await repository.upsert('trainingGoal', born(goal('goal-1')));
		await repository.upsert('cycle', born(pass('cycle-1')));
		await repository.upsert('attempt', born(attempt('attempt-1')));

		await expect(repository.listPendingUuids()).resolves.toEqual([TRAINING]);
	});
});

describe('TrainingRepository.listTrainings', () => {
	let repository: TrainingRepository;

	beforeEach(async () => {
		repository = configure();

		await repository.upsert('training', training('old', { status: 'finished' }));
		await repository.upsert(
			'training',
			training('new', { status: 'planning', createdAt: UPDATED }),
		);
	});

	it('lists the newest training first', async () => {
		const trainings = await repository.listTrainings();

		expect(trainings.map((row) => row.uuid)).toEqual(['new', 'old']);
	});

	it('finds the one still in play', async () => {
		await expect(repository.findActiveTraining()).resolves.toMatchObject({ uuid: 'new' });
	});
});

describe('TrainingRepository.updateTrainingStatus', () => {
	let repository: TrainingRepository;

	beforeEach(async () => {
		repository = configure();

		await repository.upsert('training', sealed(training(TRAINING, { status: 'calibrating' })));
	});

	it('has nothing to update for a training this device does not hold', async () => {
		const updated = await repository.updateTrainingStatus('training-9', 'planning');

		expect(updated).toBeUndefined();
	});

	it('leaves the row untouched when it already has that status', async () => {
		await repository.updateTrainingStatus(TRAINING, 'calibrating');

		const stored = await repository.find('training', TRAINING);

		expect(stored?.updatedAt).toEqual(UPDATED);
		expect(stored?.pendingSince).toBeUndefined();
	});

	it('moves the training on and leaves it waiting to go up', async () => {
		await repository.updateTrainingStatus(TRAINING, 'planning');

		const stored = await repository.find('training', TRAINING);

		expect(stored?.status).toBe('planning');
		expect(stored?.pendingSince).toBeInstanceOf(Date);
	});
});

describe('TrainingRepository.listRounds', () => {
	let repository: TrainingRepository;

	beforeEach(async () => {
		repository = configure();

		await repository.upsert('training', training('server-1', { clientRef: TRAINING }));
		await repository.upsert('calibrationRound', round('round-2', { index: 2 }));
		await repository.upsert('calibrationRound', round('round-1', { index: 1 }));
	});

	it('reads nothing under a training this device does not hold', async () => {
		await expect(repository.listRounds('training-9')).resolves.toEqual([]);
	});

	it('lists the rounds in the order they were played', async () => {
		await repository.upsert('training', training(TRAINING));

		const rounds = await repository.listRounds(TRAINING);

		expect(rounds.map((row) => row.uuid)).toEqual(['round-1', 'round-2']);
	});

	it('follows a training that went up and took the uuid the server gave it', async () => {
		await repository.upsert('calibrationRound', round('round-3', { trainingUuid: 'server-1' }));

		const rounds = await repository.listRounds(TRAINING);

		expect(rounds.map((row) => row.uuid)).toEqual(['round-3']);
	});
});

describe('TrainingRepository.listSet', () => {
	let repository: TrainingRepository;

	beforeEach(() => {
		repository = configure();
	});

	it('reads nothing for a training this device does not hold', async () => {
		await expect(repository.listSet(TRAINING)).resolves.toEqual([]);
	});

	it('reads nothing for a training whose set is not chosen yet', async () => {
		await repository.upsert('training', training(TRAINING, { status: 'planning' }));

		await expect(repository.listSet(TRAINING)).resolves.toEqual([]);
	});

	it('reads the set the training holds', async () => {
		await repository.upsert('training', training(TRAINING, { set: ['L-1', 'L-2'] }));

		await expect(repository.listSet(TRAINING)).resolves.toEqual(['L-1', 'L-2']);
	});
});
