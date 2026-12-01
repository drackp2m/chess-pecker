import { TestBed } from '@angular/core/testing';
import type { PushTrainingResult, SyncEntity } from '@chesspecker/api-definitions';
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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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
import { RekeyUseCase } from '@app/use-case/sync/rekey.use-case';
import { born } from '@app/util/sync/local-record';

const TRAINING = 'training-1';

const PUZZLE = 'puzzle-1';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

const UPDATED = new Date('2026-08-18T09:00:00.000Z');

const SERVER = {
	training: 'server-training',
	goal: 'server-goal',
	round: 'server-round',
	dealt: 'server-dealt',
	cycle: 'server-cycle',
	calibrationAttempt: 'server-attempt-1',
	cycleAttempt: 'server-attempt-2',
} as const;

const LOCAL_KEYS = new Set([
	TRAINING,
	'goal-1',
	'round-1',
	'dealt-1',
	'cycle-1',
	'cycle-1/0',
	'attempt-1',
	'attempt-2',
]);

type ObjectStore = typeof IDBObjectStore.prototype;

type Put = typeof IDBObjectStore.prototype.put;

const REAL_PUT: Put = IDBObjectStore.prototype.put;

function training(uuid: string, over: Partial<TrainingRow> = {}): TrainingRow {
	return { uuid, status: 'running', createdAt: CREATED, updatedAt: UPDATED, ...over };
}

function goal(uuid: string, trainingUuid = TRAINING): TrainingGoalRow {
	return { uuid, trainingUuid, puzzlesPerDay: 10, createdAt: CREATED, updatedAt: UPDATED };
}

function round(uuid: string, trainingUuid = TRAINING): CalibrationRoundRow {
	return {
		uuid,
		trainingUuid,
		index: 1,
		kind: 'exploration',
		rating: 1500,
		outcome: 'raise',
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

function dealt(uuid: string, roundUuid: string): CalibrationPuzzleRow {
	return {
		uuid,
		roundUuid,
		lichessId: `L-${uuid}`,
		position: 0,
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

function pass(uuid: string, trainingUuid = TRAINING): TrainingCycleRow {
	return {
		uuid,
		trainingUuid,
		index: 1,
		status: 'running',
		order: ['L-1'],
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

function attempt(uuid: string, over: Partial<AttemptRow> = {}): AttemptRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		kind: 'cycle',
		puzzleUuid: PUZZLE,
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

function draft(slotId: string, over: Partial<AttemptDraftRow> = {}): AttemptDraftRow {
	return {
		slotId,
		uuid: 'draft-attempt',
		trainingUuid: TRAINING,
		kind: 'cycle',
		puzzleUuid: PUZZLE,
		lichessId: 'L-1',
		durationMs: 1200,
		record: ['e2e4'],
		freePlayRuns: [],
		hintUsed: false,
		mistakeCount: 0,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

function assigned(
	over: Partial<Record<SyncEntity, Record<string, string>>> = {},
): PushTrainingResult['uuids'] {
	return {
		training: {},
		trainingGoal: {},
		calibrationRound: {},
		calibrationPuzzle: {},
		cycle: {},
		attempt: {},
		...over,
	};
}

function wholeTree(): PushTrainingResult['uuids'] {
	return assigned({
		training: { [TRAINING]: SERVER.training },
		trainingGoal: { 'goal-1': SERVER.goal },
		calibrationRound: { 'round-1': SERVER.round },
		calibrationPuzzle: { 'dealt-1': SERVER.dealt },
		cycle: { 'cycle-1': SERVER.cycle },
		attempt: { 'attempt-1': SERVER.calibrationAttempt, 'attempt-2': SERVER.cycleAttempt },
	});
}

async function seedTree(repository: LocalDataRepository): Promise<void> {
	await repository.upsert('training', born(training(TRAINING, { set: ['L-1'] })));
	await repository.upsert('trainingGoal', born(goal('goal-1')));
	await repository.upsert('calibrationRound', born(round('round-1')));
	await repository.upsert('calibrationPuzzle', born(dealt('dealt-1', 'round-1')));
	await repository.upsert('cycle', born(pass('cycle-1')));
	await repository.upsert(
		'attempt',
		born(attempt('attempt-1', { kind: 'calibration', roundUuid: 'round-1' })),
	);
	await repository.upsert(
		'attempt',
		born(attempt('attempt-2', { cycleUuid: 'cycle-1', position: 0 })),
	);
}

async function keys(repository: LocalDataRepository): Promise<string[]> {
	const tables = await Promise.all([
		repository.list('training'),
		repository.list('trainingGoal'),
		repository.list('calibrationRound'),
		repository.list('calibrationPuzzle'),
		repository.list('cycle'),
		repository.list('attempt'),
	]);

	return tables.flat().map((row) => row.uuid);
}

async function references(repository: LocalDataRepository): Promise<string[]> {
	const [goals, rounds, puzzles, cycles, attempts, drafts] = await Promise.all([
		repository.list('trainingGoal'),
		repository.list('calibrationRound'),
		repository.list('calibrationPuzzle'),
		repository.list('cycle'),
		repository.list('attempt'),
		repository.list('attemptDraft'),
	]);

	return [
		...goals.map((row) => row.trainingUuid),
		...rounds.map((row) => row.trainingUuid),
		...puzzles.map((row) => row.roundUuid),
		...cycles.map((row) => row.trainingUuid),
		...attempts.flatMap((row) => [row.trainingUuid, row.roundUuid, row.cycleUuid]),
		...drafts.flatMap((row) => [row.slotId, row.trainingUuid, row.roundUuid, row.cycleUuid]),
	].filter((reference): reference is string => undefined !== reference);
}

function isKeyed(value: unknown): value is { readonly uuid: string } {
	return 'object' === typeof value && null !== value && 'uuid' in value;
}

function failWriting(uuid: string): void {
	IDBObjectStore.prototype.put = function (
		this: ObjectStore,
		value: unknown,
		key?: IDBValidKey,
	): ReturnType<Put> {
		if (isKeyed(value) && uuid === value.uuid) {
			throw new DOMException('the disk is full', 'QuotaExceededError');
		}

		return REAL_PUT.call(this, value, key);
	};
}

function configure() {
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

	return {
		repository: TestBed.inject(LocalDataRepository),
		rekey: TestBed.inject(RekeyUseCase),
	};
}

describe('RekeyUseCase', () => {
	let repository: LocalDataRepository;
	let rekey: RekeyUseCase;

	beforeEach(() => {
		({ repository, rekey } = configure());
	});

	afterEach(() => {
		IDBObjectStore.prototype.put = REAL_PUT;
	});

	describe('when the server named the whole tree', () => {
		beforeEach(async () => {
			await seedTree(repository);
		});

		it('moves every row to the uuid the server gave it', async () => {
			await rekey.execute(TRAINING, wholeTree());

			await expect(keys(repository)).resolves.toEqual([
				SERVER.training,
				SERVER.goal,
				SERVER.round,
				SERVER.dealt,
				SERVER.cycle,
				SERVER.calibrationAttempt,
				SERVER.cycleAttempt,
			]);
		});

		it('points every child at the new key of its parent', async () => {
			await rekey.execute(TRAINING, wholeTree());

			await expect(repository.find('trainingGoal', SERVER.goal)).resolves.toMatchObject({
				trainingUuid: SERVER.training,
			});
			await expect(repository.find('calibrationPuzzle', SERVER.dealt)).resolves.toMatchObject({
				roundUuid: SERVER.round,
			});
			await expect(repository.find('cycle', SERVER.cycle)).resolves.toMatchObject({
				trainingUuid: SERVER.training,
				order: ['L-1'],
			});
			await expect(repository.find('attempt', SERVER.calibrationAttempt)).resolves.toMatchObject({
				trainingUuid: SERVER.training,
				roundUuid: SERVER.round,
			});
			await expect(repository.find('attempt', SERVER.cycleAttempt)).resolves.toMatchObject({
				trainingUuid: SERVER.training,
				cycleUuid: SERVER.cycle,
				position: 0,
			});
		});

		it('leaves no reference to an old key in any of the six tables nor in the draft', async () => {
			await repository.upsert(
				'attemptDraft',
				draft('cycle-1/0', { cycleUuid: 'cycle-1', position: 0 }),
			);
			await repository.upsert(
				'attemptDraft',
				draft(`${TRAINING}/round-1/${PUZZLE}`, { kind: 'calibration', roundUuid: 'round-1' }),
			);

			await rekey.execute(TRAINING, wholeTree());

			const left = (await references(repository)).filter((reference) => LOCAL_KEYS.has(reference));

			expect(left).toEqual([]);
		});

		it('keeps the uuid the row was born with as its `clientRef`', async () => {
			await rekey.execute(TRAINING, wholeTree());

			await expect(repository.find('training', SERVER.training)).resolves.toMatchObject({
				clientRef: TRAINING,
				pendingSince: UPDATED,
				set: ['L-1'],
			});
			await expect(repository.find('cycle', SERVER.cycle)).resolves.toMatchObject({
				clientRef: 'cycle-1',
			});
		});

		it('does not touch a tree the push did not name', async () => {
			await repository.upsert('training', born(training('training-2')));
			await repository.upsert('trainingGoal', born(goal('goal-2', 'training-2')));

			await rekey.execute(TRAINING, wholeTree());

			await expect(repository.find('trainingGoal', 'goal-2')).resolves.toMatchObject({
				trainingUuid: 'training-2',
			});
		});
	});

	describe('when only a branch moved', () => {
		it('follows the round from the puzzles it dealt', async () => {
			await repository.upsert('calibrationRound', born(round('round-1')));
			await repository.upsert('calibrationPuzzle', born(dealt('dealt-1', 'round-1')));

			await rekey.execute(TRAINING, assigned({ calibrationRound: { 'round-1': SERVER.round } }));

			await expect(repository.find('calibrationPuzzle', 'dealt-1')).resolves.toMatchObject({
				roundUuid: SERVER.round,
			});
		});

		it('follows the cycle from the attempts played in it', async () => {
			await repository.upsert('cycle', born(pass('cycle-1')));
			await repository.upsert(
				'attempt',
				born(attempt('attempt-2', { cycleUuid: 'cycle-1', position: 0 })),
			);

			await rekey.execute(TRAINING, assigned({ cycle: { 'cycle-1': SERVER.cycle } }));

			await expect(repository.find('attempt', 'attempt-2')).resolves.toMatchObject({
				cycleUuid: SERVER.cycle,
				position: 0,
			});
		});

		it('writes nothing when the server gave back the same uuids', async () => {
			await seedTree(repository);

			await rekey.execute(TRAINING, assigned({ training: { [TRAINING]: TRAINING } }));

			await expect(keys(repository)).resolves.toEqual([
				TRAINING,
				'goal-1',
				'round-1',
				'dealt-1',
				'cycle-1',
				'attempt-1',
				'attempt-2',
			]);
		});

		it('skips a row another tab already took away', async () => {
			await repository.upsert('training', born(training(TRAINING)));
			await repository.upsert('trainingGoal', born(goal('goal-1')));

			await rekey.execute(
				TRAINING,
				assigned({
					training: { [TRAINING]: SERVER.training },
					trainingGoal: { 'goal-1': SERVER.goal, gone: 'server-gone' },
				}),
			);

			await expect(repository.find('trainingGoal', 'server-gone')).resolves.toBeUndefined();
			await expect(repository.find('trainingGoal', SERVER.goal)).resolves.toMatchObject({
				trainingUuid: SERVER.training,
			});
		});
	});

	describe('the draft, which never goes up but sits in a slot', () => {
		it('moves to the slot of its position in the cycle under its new key', async () => {
			await repository.upsert('cycle', born(pass('cycle-1')));
			await repository.upsert(
				'attemptDraft',
				draft('cycle-1/0', { cycleUuid: 'cycle-1', position: 0 }),
			);

			await rekey.execute(TRAINING, assigned({ cycle: { 'cycle-1': SERVER.cycle } }));

			await expect(repository.find('attemptDraft', 'cycle-1/0')).resolves.toBeUndefined();
			await expect(repository.find('attemptDraft', `${SERVER.cycle}/0`)).resolves.toMatchObject({
				slotId: `${SERVER.cycle}/0`,
				cycleUuid: SERVER.cycle,
				position: 0,
				trainingUuid: TRAINING,
			});
		});

		it('moves with the round and the training it hangs from', async () => {
			await repository.upsert('calibrationRound', born(round('round-1')));
			await repository.upsert(
				'attemptDraft',
				draft(`${TRAINING}/round-1/${PUZZLE}`, { kind: 'calibration', roundUuid: 'round-1' }),
			);

			await rekey.execute(
				TRAINING,
				assigned({
					training: { [TRAINING]: SERVER.training },
					calibrationRound: { 'round-1': SERVER.round },
				}),
			);

			await expect(
				repository.find('attemptDraft', `${TRAINING}/round-1/${PUZZLE}`),
			).resolves.toBeUndefined();
			await expect(
				repository.find('attemptDraft', `${SERVER.training}/${SERVER.round}/${PUZZLE}`),
			).resolves.toMatchObject({ trainingUuid: SERVER.training, roundUuid: SERVER.round });
		});

		it('stays where it is when only the training moved', async () => {
			await repository.upsert('training', born(training(TRAINING)));
			await repository.upsert('cycle', born(pass('cycle-1')));
			await repository.upsert(
				'attemptDraft',
				draft('cycle-1/0', { cycleUuid: 'cycle-1', position: 0 }),
			);

			await rekey.execute(TRAINING, assigned({ training: { [TRAINING]: SERVER.training } }));

			await expect(repository.find('attemptDraft', 'cycle-1/0')).resolves.toMatchObject({
				cycleUuid: 'cycle-1',
				trainingUuid: SERVER.training,
			});
		});

		it('leaves the draft of another training alone', async () => {
			await repository.upsert('training', born(training(TRAINING)));
			await repository.upsert(
				'attemptDraft',
				draft(`training-2//${PUZZLE}`, { trainingUuid: 'training-2' }),
			);

			await rekey.execute(TRAINING, assigned({ training: { [TRAINING]: SERVER.training } }));

			await expect(repository.find('attemptDraft', `training-2//${PUZZLE}`)).resolves.toMatchObject(
				{ trainingUuid: 'training-2' },
			);
		});
	});

	describe('when a write fails halfway', () => {
		it('leaves the whole tree with the uuids it had', async () => {
			await seedTree(repository);
			failWriting(SERVER.training);

			await expect(rekey.execute(TRAINING, wholeTree())).rejects.toThrow();

			await expect(keys(repository)).resolves.toEqual([
				TRAINING,
				'goal-1',
				'round-1',
				'dealt-1',
				'cycle-1',
				'attempt-1',
				'attempt-2',
			]);
			await expect(repository.find('trainingGoal', 'goal-1')).resolves.toMatchObject({
				trainingUuid: TRAINING,
			});
			await expect(repository.find('attempt', 'attempt-2')).resolves.toMatchObject({
				cycleUuid: 'cycle-1',
			});
		});
	});
});
