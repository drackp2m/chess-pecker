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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TrainingPolicy } from '@app/definition/training-policy.constant';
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
import { TrainingLocalRepository } from '@app/repository/training-local.repository';
import { GetTrainingProgressUseCase } from '@app/use-case/get-training-progress.use-case';

const TRAINING = 'training-1';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

function at(minutes: number): Date {
	return new Date(CREATED.getTime() + minutes * 60_000);
}

function stamps(minutes = 0): { createdAt: Date; updatedAt: Date } {
	return { createdAt: at(minutes), updatedAt: at(minutes) };
}

function training(): TrainingRow {
	return { uuid: TRAINING, status: 'running', ...stamps() };
}

function goal(uuid: string, minutes: number, over: Partial<TrainingGoalRow> = {}): TrainingGoalRow {
	return { uuid, trainingUuid: TRAINING, ...stamps(minutes), ...over };
}

function setEntry(lichessId: string): TrainingPuzzleRow {
	return { uuid: `set-${lichessId}`, trainingUuid: TRAINING, lichessId, rating: 1500, ...stamps() };
}

function round(index: number, over: Partial<CalibrationRoundRow> = {}): CalibrationRoundRow {
	return {
		uuid: `round-${index.toString()}`,
		trainingUuid: TRAINING,
		index,
		kind: 'refine',
		rating: 1500,
		outcome: 'pending',
		...stamps(index),
		...over,
	};
}

function dealt(roundUuid: string, position: number): CalibrationPuzzleRow {
	return {
		uuid: `${roundUuid}-dealt-${position.toString()}`,
		roundUuid,
		lichessId: `${roundUuid}-P${position.toString()}`,
		position,
		...stamps(),
	};
}

function attempt(uuid: string, over: Partial<AttemptRow> = {}): AttemptRow {
	return {
		uuid,
		trainingUuid: TRAINING,
		kind: 'cycle',
		puzzleUuid: `puzzle-${uuid}`,
		lichessId: `lichess-${uuid}`,
		durationMs: 10_000,
		record: [],
		freePlayRuns: [],
		solved: true,
		closure: 'found',
		hintUsed: false,
		mistakeCount: 0,
		...stamps(),
		...over,
	};
}

function cycle(index: number, over: Partial<TrainingCycleRow> = {}): TrainingCycleRow {
	return {
		uuid: `cycle-${index.toString()}`,
		trainingUuid: TRAINING,
		index,
		status: 'finished',
		...stamps(100 * index),
		...over,
	};
}

function item(cycleUuid: string, position: number): CycleItemRow {
	return {
		uuid: `${cycleUuid}-item-${position.toString()}`,
		cycleUuid,
		trainingPuzzleUuid: `set-P${position.toString()}`,
		lichessId: `P${position.toString()}`,
		position,
		...stamps(),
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

	TestBed.configureTestingModule({});

	return {
		repository: TestBed.inject(TrainingLocalRepository),
		useCase: TestBed.inject(GetTrainingProgressUseCase),
	};
}

describe('GetTrainingProgressUseCase', () => {
	let repository: TrainingLocalRepository;
	let useCase: GetTrainingProgressUseCase;

	/** One cycle whose slots were each played once, taking these durations. */
	async function playedCycle(
		index: number,
		durations: readonly number[],
		total = durations.length,
	): Promise<void> {
		const row = cycle(index);
		const items = Array.from({ length: total }, (_unused, position) => item(row.uuid, position));

		await repository.insert('cycle', row);
		await repository.batchInsert('cycleItem', items);
		await repository.batchInsert(
			'attempt',
			durations.map((durationMs, position) =>
				attempt(`${row.uuid}-attempt-${position.toString()}`, {
					cycleItemUuid: item(row.uuid, position).uuid,
					durationMs,
					...stamps(100 * index + position),
				}),
			),
		);
	}

	beforeEach(async () => {
		({ repository, useCase } = configure());

		await repository.insert('training', training());
	});

	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('fails with the error of attempts this device could not read', async () => {
		const failure = new Error('blocked');

		vi.spyOn(repository, 'findAllByIndex').mockRejectedValueOnce(failure);

		await expect(useCase.execute(TRAINING)).rejects.toBe(failure);
	});

	it('answers an empty progress for a training with nothing under it yet', async () => {
		await expect(useCase.execute(TRAINING)).resolves.toEqual({
			calibration: { rating: null, averageDurationMs: null, rounds: [] },
			setSize: 0,
			goal: null,
			estimatedFirstCycleDays: null,
			cycles: [],
			suggestFinish: false,
		});
	});

	it('counts each calibration round over what it dealt and what was played of it', async () => {
		await repository.insert('calibrationRound', round(1, { outcome: 'raise', rating: 1200 }));
		await repository.batchInsert('calibrationPuzzle', [dealt('round-1', 0), dealt('round-1', 1)]);
		await repository.insert(
			'attempt',
			attempt('a-1', { kind: 'calibration', roundUuid: 'round-1', durationMs: 3000 }),
		);

		const { calibration } = await useCase.execute(TRAINING);

		expect(calibration.rounds).toEqual([
			{
				uuid: 'round-1',
				index: 1,
				kind: 'refine',
				rating: 1200,
				outcome: 'raise',
				attempted: 1,
				total: 2,
				solved: 1,
				averageDurationMs: 3000,
			},
		]);
	});

	it('takes the calibrated rating and pace from the accepted round', async () => {
		await repository.batchInsert('calibrationRound', [
			round(1, { outcome: 'raise', rating: 1200 }),
			round(2, { outcome: 'accept', rating: 1300 }),
		]);
		await repository.batchInsert('attempt', [
			attempt('a-1', { kind: 'calibration', roundUuid: 'round-1', durationMs: 9000 }),
			attempt('a-2', { kind: 'calibration', roundUuid: 'round-2', durationMs: 4000 }),
			attempt('a-3', { kind: 'calibration', roundUuid: 'round-2', durationMs: 6000 }),
		]);

		const { calibration } = await useCase.execute(TRAINING);

		expect(calibration.rating).toBe(1300);
		expect(calibration.averageDurationMs).toBe(5000);
	});

	it('takes the latest goal and estimates the first cycle from its daily pace', async () => {
		await repository.batchInsert('trainingPuzzle', [setEntry('A'), setEntry('B'), setEntry('C')]);
		await repository.batchInsert('trainingGoal', [
			goal('goal-1', 1, { puzzlesPerDay: 1 }),
			goal('goal-2', 2, { puzzlesPerDay: 2, endDate: '2026-12-31' }),
		]);

		const progress = await useCase.execute(TRAINING);

		expect(progress.setSize).toBe(3);
		expect(progress.goal).toEqual({ puzzlesPerDay: 2, endDate: '2026-12-31' });
		expect(progress.estimatedFirstCycleDays).toBe(2);
	});

	it('does not estimate the first cycle for a goal without a daily pace', async () => {
		await repository.insert('trainingPuzzle', setEntry('A'));
		await repository.insert('trainingGoal', goal('goal-1', 1, { endDate: '2026-12-31' }));

		const progress = await useCase.execute(TRAINING);

		expect(progress.goal).toEqual({ puzzlesPerDay: null, endDate: '2026-12-31' });
		expect(progress.estimatedFirstCycleDays).toBeNull();
	});

	it('sums each cycle over the attempts played in its own slots', async () => {
		await playedCycle(1, [2000, 4000], 3);
		await repository.insert(
			'attempt',
			attempt('wrong-slot', { cycleItemUuid: 'cycle-9-item-0', durationMs: 99_000 }),
		);

		const [first] = (await useCase.execute(TRAINING)).cycles;

		expect(first).toEqual({
			uuid: 'cycle-1',
			index: 1,
			status: 'finished',
			startedAt: at(100).toISOString(),
			attempted: 2,
			total: 3,
			solved: 2,
			accuracy: 1,
			totalDurationMs: 6000,
			averageDurationMs: 3000,
			targetDurationMs: null,
			lastAttemptAt: at(101).toISOString(),
		});
	});

	it('sets each later cycle a target that shrinks from the first one, then holds', async () => {
		await playedCycle(1, [100_000]);
		await playedCycle(2, [50_000]);
		await playedCycle(5, [20_000]);

		const targets = (await useCase.execute(TRAINING)).cycles.map((row) => row.targetDurationMs);

		expect(targets).toEqual([null, 50_000, 25_000]);
	});

	it('does not suggest finishing before the minimum number of whole cycles', async () => {
		for (let index = 1; index < TrainingPolicy.minCycles; index++) {
			await playedCycle(index, [1000]);
		}

		expect((await useCase.execute(TRAINING)).suggestFinish).toBe(false);
	});

	it('suggests finishing once the last whole cycle barely improved on the one before', async () => {
		const durations = [100_000, 60_000, 50_000, 46_000];

		for (const [position, duration] of durations.entries()) {
			await playedCycle(position + 1, [duration]);
		}

		expect((await useCase.execute(TRAINING)).suggestFinish).toBe(true);
	});

	it('does not suggest finishing while the last whole cycle still improved enough', async () => {
		const durations = [100_000, 60_000, 50_000, 40_000];

		for (const [position, duration] of durations.entries()) {
			await playedCycle(position + 1, [duration]);
		}

		expect((await useCase.execute(TRAINING)).suggestFinish).toBe(false);
	});
});
