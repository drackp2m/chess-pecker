import { TestBed } from '@angular/core/testing';
import type { SyncEntity } from '@chesspecker/api-definitions';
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

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	CalibrationRoundRow,
	TrainingCycleRow,
	TrainingGoalRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import {
	BuildTrainingPushUseCase,
	TrainingTreePush,
} from '@app/use-case/sync/build-training-push.use-case';
import { SyncableRow, born, confirmed, rejected } from '@app/util/sync/local-record';
import { SENT_OPEN } from '@app/util/sync/sync-manifest';

const TRAINING = 'training-1';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

const UPDATED = new Date('2026-08-18T09:00:00.000Z');

const SYNCED = new Date('2026-08-18T09:15:00.000Z');

const REFUSED_AT = new Date('2026-08-18T09:20:00.000Z');

const FINISHED = new Date('2026-08-18T09:30:00.000Z');

const ORDER = ['L-0', 'L-1', 'L-2'];

function sealed<T extends SyncableRow>(row: T): T {
	return confirmed(born(row), SYNCED);
}

function refused<T extends SyncableRow>(row: T): T {
	return rejected(born(row), REFUSED_AT, 'sync/unknown puzzle');
}

function waitingUp<T extends SyncableRow>(row: T): T {
	return { ...sealed(row), pendingSince: FINISHED };
}

function promised(push: TrainingTreePush | undefined): Record<SyncEntity, string[]> | undefined {
	if (undefined === push) {
		return undefined;
	}

	return Object.fromEntries(
		SYNC_ENTITIES.map((entity) => [entity, [...push.manifest[entity].keys()]]),
	) as Record<SyncEntity, string[]>;
}

function training(uuid: string, over: Partial<TrainingRow> = {}): TrainingRow {
	return { uuid, status: 'running', createdAt: CREATED, updatedAt: UPDATED, ...over };
}

function finishedTraining(): TrainingRow {
	return training(TRAINING, {
		status: 'finished',
		finishedReason: 'completed',
		finishedAt: FINISHED,
	});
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
		dealt: ['L-0'],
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
		order: ORDER,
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

function at(cycleUuid: string, position: number): AttemptRow {
	return attempt(`${cycleUuid}-attempt-${position.toString()}`, {
		cycleUuid,
		position,
		lichessId: ORDER[position] ?? 'L-x',
	});
}

function allPlayed(cycleUuid: string): AttemptRow[] {
	return ORDER.map((_lichessId, position) => born(at(cycleUuid, position)));
}

const GOAL_FILL = SyncPolicy.pushBatchSize - 1;

function longRecord(): string {
	return 'e'.repeat(SyncPolicy.pushBatchBytes);
}

function played(uuid: string, over: Partial<AttemptRow> = {}): AttemptRow {
	return attempt(uuid, {
		kind: 'calibration',
		roundUuid: 'round-1',
		position: 0,
		lichessId: 'L-0',
		...over,
	});
}

async function fillBudget(repository: LocalDataRepository, room = 0): Promise<void> {
	await repository.upsertMany(
		'trainingGoal',
		Array.from({ length: GOAL_FILL - room }, (_unused, index) =>
			born(goal(`goal-${index.toString().padStart(3, '0')}`)),
		),
	);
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
		build: TestBed.inject(BuildTrainingPushUseCase),
	};
}

describe('BuildTrainingPushUseCase', () => {
	let repository: LocalDataRepository;
	let build: BuildTrainingPushUseCase;

	beforeEach(() => {
		({ repository, build } = configure());
	});

	it('builds nothing for a training this device does not hold', async () => {
		await expect(build.execute(TRAINING)).resolves.toBeUndefined();
	});

	it('builds nothing for a training the server refused', async () => {
		await repository.upsert('training', refused(training(TRAINING)));
		await repository.upsert('trainingGoal', born(goal('goal-1')));

		await expect(build.execute(TRAINING)).resolves.toBeUndefined();
	});

	it('builds nothing when the tree has nothing waiting', async () => {
		await repository.upsert('training', sealed(training(TRAINING)));
		await repository.upsert('trainingGoal', sealed(goal('goal-1')));

		await expect(build.execute(TRAINING)).resolves.toBeUndefined();
	});

	it('hangs every branch off the training, parents before children', async () => {
		await repository.upsert('training', born(training(TRAINING, { set: ORDER })));
		await repository.upsert('trainingGoal', born(goal('goal-1')));
		await repository.upsert('calibrationRound', born(round('round-1')));
		await repository.upsert('cycle', born(pass('cycle-1')));
		await repository.upsert('attempt', born(played('attempt-1')));
		await repository.upsert('attempt', born(at('cycle-1', 0)));

		const push = await build.execute(TRAINING);

		expect(push?.request.training).toMatchObject({
			clientRef: TRAINING,
			status: 'running',
			set: ORDER,
			goals: [{ clientRef: 'goal-1', puzzlesPerDay: 10 }],
			rounds: [
				{
					clientRef: 'round-1',
					dealt: ['L-0'],
					attempts: [{ clientRef: 'attempt-1', position: 0, lichessId: 'L-0' }],
				},
			],
			cycles: [
				{
					clientRef: 'cycle-1',
					order: ORDER,
					attempts: [{ clientRef: 'cycle-1-attempt-0', position: 0, lichessId: 'L-0' }],
				},
			],
		});
		expect(promised(push)).toEqual({
			training: [TRAINING],
			trainingGoal: ['goal-1'],
			calibrationRound: ['round-1'],
			cycle: ['cycle-1'],
			attempt: ['attempt-1', 'cycle-1-attempt-0'],
		});
	});

	describe('the set', () => {
		it('travels with the training while the training waits to go up', async () => {
			await repository.upsert('training', waitingUp(training(TRAINING, { set: ORDER })));

			const push = await build.execute(TRAINING);

			expect(push?.request.training).toMatchObject({ uuid: TRAINING, set: ORDER });
		});

		it('stays here once the training is up', async () => {
			await repository.upsert('training', sealed(training(TRAINING, { set: ORDER })));
			await repository.upsert('trainingGoal', born(goal('goal-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training).not.toHaveProperty('set');
		});

		it('is left out while none was chosen', async () => {
			await repository.upsert('training', born(training(TRAINING, { status: 'planning' })));

			const push = await build.execute(TRAINING);

			expect(push?.request.training).not.toHaveProperty('set');
		});
	});

	it('leaves out a goal the server already refused', async () => {
		await repository.upsert('training', sealed(training(TRAINING)));
		await repository.upsert('trainingGoal', refused(goal('goal-1')));
		await repository.upsert('trainingGoal', born(goal('goal-2')));

		const push = await build.execute(TRAINING);

		expect(push?.request.training.goals).toMatchObject([{ clientRef: 'goal-2' }]);
		expect(promised(push)?.trainingGoal).toEqual(['goal-2']);
	});

	describe('a round', () => {
		it('is left out, with what hangs off it, once the server refused it', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('calibrationRound', refused(round('round-1')));
			await repository.upsert('attempt', born(played('attempt-1')));
			await repository.upsert('trainingGoal', born(goal('goal-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds).toEqual([]);
			expect(promised(push)?.attempt).toEqual([]);
		});

		it('travels as a parent, already up, of what is waiting under it', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('calibrationRound', sealed(round('round-1')));
			await repository.upsert('attempt', born(played('attempt-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds).toMatchObject([
				{ uuid: 'round-1', attempts: [{ clientRef: 'attempt-1' }] },
			]);
			expect(push?.request.training.rounds[0]).not.toHaveProperty('dealt');
			expect(promised(push)?.calibrationRound).toEqual([]);
		});

		it('carries what it dealt out while it waits to go up', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert(
				'calibrationRound',
				waitingUp(round('round-1', { outcome: 'pending', dealt: ORDER })),
			);

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds).toMatchObject([{ uuid: 'round-1', dealt: ORDER }]);
		});

		it('leaves out what it dealt while it has dealt nothing here', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('calibrationRound', born(round('round-1', { dealt: [] })));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds[0]).not.toHaveProperty('dealt');
		});

		it('says what it decided once everything under it travels too', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('calibrationRound', born(round('round-1', { outcome: 'accept' })));
			await repository.upsert('attempt', born(played('attempt-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds[0]?.outcome).toBe('accept');
			expect(push?.manifest.calibrationRound.get('round-1')).toBe(UPDATED.getTime());
		});

		it('travels undecided while an exercise it dealt has no attempt here', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert(
				'calibrationRound',
				born(round('round-1', { outcome: 'accept', dealt: ['L-0', 'L-1'] })),
			);
			await repository.upsert('attempt', born(played('attempt-1')));
			await repository.upsert('attempt', refused(played('attempt-2', { position: 1 })));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds).toMatchObject([
				{ clientRef: 'round-1', outcome: 'pending', attempts: [{ clientRef: 'attempt-1' }] },
			]);
			expect(push?.manifest.calibrationRound.get('round-1')).toBe(SENT_OPEN);
		});

		it('stays here once up, decided short of an exercise and with nothing new', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('trainingGoal', born(goal('goal-1')));
			await repository.upsert(
				'calibrationRound',
				waitingUp(round('round-1', { outcome: 'accept', dealt: ['L-0', 'L-1'] })),
			);
			await repository.upsert('attempt', sealed(played('attempt-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds).toEqual([]);
			expect(promised(push)?.calibrationRound).toEqual([]);
		});

		it('travels undecided, and stays waiting, while what hangs off it does not fit', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await fillBudget(repository);
			await repository.upsert('calibrationRound', born(round('round-1', { outcome: 'accept' })));
			await repository.upsert('attempt', born(played('attempt-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds).toMatchObject([
				{ clientRef: 'round-1', outcome: 'pending', attempts: [] },
			]);
			expect(push?.manifest.calibrationRound.get('round-1')).toBe(SENT_OPEN);
		});
	});

	describe('a cycle', () => {
		it('travels by index, so a cycle closes up there before the next one starts', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('cycle', born(pass('cycle-a', { index: 2 })));
			await repository.upsert('cycle', born(pass('cycle-b', { index: 1, status: 'cancelled' })));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.cycles.map((cycle) => cycle.clientRef)).toEqual([
				'cycle-b',
				'cycle-a',
			]);
		});

		it('carries its order while it waits, and its attempts by position', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('cycle', born(pass('cycle-1')));
			await repository.upsertMany('attempt', [born(at('cycle-1', 2)), born(at('cycle-1', 0))]);

			const push = await build.execute(TRAINING);

			expect(push?.request.training.cycles[0]).toMatchObject({
				order: ORDER,
				attempts: [{ position: 0 }, { position: 2 }],
			});
		});

		it('travels without its order, as a parent, once it is up', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('cycle', sealed(pass('cycle-1')));
			await repository.upsert('attempt', born(at('cycle-1', 1)));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.cycles[0]).toMatchObject({ uuid: 'cycle-1' });
			expect(push?.request.training.cycles[0]).not.toHaveProperty('order');
			expect(promised(push)?.cycle).toEqual([]);
		});

		it('is left out when it is up and nothing under it waits', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('cycle', sealed(pass('cycle-1')));
			await repository.upsert('attempt', sealed(at('cycle-1', 0)));
			await repository.upsert('trainingGoal', born(goal('goal-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.cycles).toEqual([]);
		});

		it('stops the cycles at one the server refused', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('cycle', refused(pass('cycle-1', { status: 'finished' })));
			await repository.upsert('cycle', born(pass('cycle-2', { index: 2 })));

			await expect(build.execute(TRAINING)).resolves.toBeUndefined();
		});

		it('closes, and stops waiting, in the request that carries its last attempt', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('cycle', waitingUp(pass('cycle-1', { status: 'finished' })));
			await repository.upsertMany('attempt', [
				sealed(at('cycle-1', 0)),
				sealed(at('cycle-1', 1)),
				born(at('cycle-1', 2)),
			]);

			const push = await build.execute(TRAINING);

			expect(push?.request.training.cycles[0]).toMatchObject({
				status: 'finished',
				attempts: [{ position: 2 }],
			});
			expect(push?.manifest.cycle.get('cycle-1')).toBe(UPDATED.getTime());
		});

		it('travels open, and stays waiting, while its last attempt does not fit', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await fillBudget(repository, 1);
			await repository.upsert('cycle', born(pass('cycle-1', { status: 'finished' })));
			await repository.upsertMany('attempt', allPlayed('cycle-1'));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.cycles).toMatchObject([
				{ clientRef: 'cycle-1', status: 'running', attempts: [{ position: 0 }] },
			]);
			expect(push?.manifest.cycle.get('cycle-1')).toBe(SENT_OPEN);
		});

		it('holds back the next cycle while the one before travels open', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await fillBudget(repository, 1);
			await repository.upsert('cycle', born(pass('cycle-1', { status: 'finished' })));
			await repository.upsert('cycle', born(pass('cycle-2', { index: 2 })));
			await repository.upsertMany('attempt', allPlayed('cycle-1'));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.cycles.map((cycle) => cycle.clientRef)).toEqual(['cycle-1']);
			expect(promised(push)?.cycle).toEqual(['cycle-1']);
		});

		it('travels open while a position of it was refused, and holds back the next', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('cycle', born(pass('cycle-1', { status: 'finished' })));
			await repository.upsert('cycle', born(pass('cycle-2', { index: 2 })));
			await repository.upsertMany('attempt', [
				born(at('cycle-1', 0)),
				refused(at('cycle-1', 1)),
				born(at('cycle-1', 2)),
			]);

			const push = await build.execute(TRAINING);

			expect(push?.request.training.cycles).toMatchObject([
				{
					clientRef: 'cycle-1',
					status: 'running',
					attempts: [{ position: 0 }, { position: 2 }],
				},
			]);
			expect(push?.manifest.cycle.get('cycle-1')).toBe(SENT_OPEN);
		});

		it('is left out once it is up and can say nothing new, and so is the next', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('cycle', waitingUp(pass('cycle-1', { status: 'finished' })));
			await repository.upsert('cycle', born(pass('cycle-2', { index: 2 })));
			await repository.upsertMany('attempt', [sealed(at('cycle-1', 0)), refused(at('cycle-1', 1))]);

			await expect(build.execute(TRAINING)).resolves.toBeUndefined();
		});

		it('says it was cancelled however much of it was played', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('cycle', waitingUp(pass('cycle-1', { status: 'cancelled' })));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.cycles[0]?.status).toBe('cancelled');
		});
	});

	describe('a finished training', () => {
		it('says it is finished once everything under it travels too', async () => {
			await repository.upsert('training', waitingUp(finishedTraining()));
			await repository.upsert('cycle', sealed(pass('cycle-1')));
			await repository.upsert('attempt', born(at('cycle-1', 0)));

			const push = await build.execute(TRAINING);

			expect(push?.request.training).toMatchObject({
				status: 'finished',
				finishedReason: 'completed',
				finishedAt: FINISHED.toISOString(),
			});
		});

		it('travels open, and stays waiting, while what hangs off it does not fit', async () => {
			await repository.upsert('training', waitingUp(finishedTraining()));
			await fillBudget(repository);
			await repository.upsert('cycle', sealed(pass('cycle-1')));
			await repository.upsert('attempt', born(at('cycle-1', 0)));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.status).toBe('running');
			expect(push?.request.training).not.toHaveProperty('finishedReason');
			expect(push?.request.training).not.toHaveProperty('finishedAt');
			expect(push?.manifest.training.get(TRAINING)).toBe(SENT_OPEN);
		});

		it('travels open as planned when it never reached a cycle', async () => {
			await repository.upsert('training', waitingUp(finishedTraining()));
			await fillBudget(repository);
			await repository.upsert('calibrationRound', sealed(round('round-1', { outcome: 'accept' })));
			await repository.upsert('attempt', born(played('attempt-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.status).toBe('planning');
		});

		it('travels open as calibrating when no round settled the level', async () => {
			await repository.upsert('training', waitingUp(finishedTraining()));
			await fillBudget(repository);
			await repository.upsert('calibrationRound', sealed(round('round-1')));
			await repository.upsert('attempt', born(played('attempt-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.status).toBe('calibrating');
		});

		it('says it is finished from the start when the server does not know it yet', async () => {
			await repository.upsert('training', born(finishedTraining()));
			await fillBudget(repository);
			await repository.upsert('cycle', born(pass('cycle-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.status).toBe('finished');
			expect(push?.manifest.training.get(TRAINING)).toBe(UPDATED.getTime());
		});
	});

	describe('when the budget runs out', () => {
		it('spends it on what comes first and stops there', async () => {
			await repository.upsert('training', born(training(TRAINING)));
			await fillBudget(repository);
			await repository.upsert('cycle', born(pass('cycle-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.goals).toHaveLength(GOAL_FILL);
			expect(promised(push)?.cycle).toEqual([]);
			expect(push?.request.training.cycles).toEqual([]);
		});

		it('does not send a child whose parent did not fit', async () => {
			await repository.upsert('training', born(training(TRAINING)));
			await fillBudget(repository);
			await repository.upsert('calibrationRound', born(round('round-1')));
			await repository.upsert('attempt', born(played('attempt-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds).toEqual([]);
			expect(promised(push)?.calibrationRound).toEqual([]);
			expect(promised(push)?.attempt).toEqual([]);
		});

		it('drops a parent that is already up once nothing under it fits either', async () => {
			await repository.upsert('training', born(training(TRAINING)));
			await fillBudget(repository);
			await repository.upsert('calibrationRound', sealed(round('round-1')));
			await repository.upsert('attempt', born(played('attempt-1')));

			const push = await build.execute(TRAINING);

			expect(push?.request.training.rounds).toEqual([]);
			expect(promised(push)?.attempt).toEqual([]);
		});

		it('counts the bytes an attempt carries, not just the row', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('calibrationRound', sealed(round('round-1')));
			await repository.upsert('attempt', born(played('attempt-1', { record: [longRecord()] })));
			await repository.upsert('attempt', born(played('attempt-2', { position: 1 })));

			const push = await build.execute(TRAINING);

			expect(promised(push)?.attempt).toEqual(['attempt-1']);
		});

		it('sends nothing after the first row that did not fit, however light', async () => {
			await repository.upsert('training', sealed(training(TRAINING)));
			await repository.upsert('calibrationRound', sealed(round('round-1')));
			await repository.upsert('attempt', born(played('attempt-1', { record: [longRecord()] })));
			await repository.upsert(
				'attempt',
				born(played('attempt-2', { position: 1, record: [longRecord()] })),
			);
			await repository.upsert('cycle', born(pass('cycle-1')));

			const push = await build.execute(TRAINING);

			expect(promised(push)?.attempt).toEqual(['attempt-1']);
			expect(promised(push)?.cycle).toEqual([]);
		});
	});
});
