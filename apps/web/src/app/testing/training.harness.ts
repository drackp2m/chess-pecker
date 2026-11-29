import { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { CycleProgress, TrainingProgress } from '@chesspecker/api-definitions';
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

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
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
import { AssertCatalogDownloadedUseCase } from '@app/use-case/assert-catalog-downloaded.use-case';

export const TRAINING = 'training-1';

export const CREATED = new Date('2026-08-01T09:00:00.000Z');

export const UPDATED = new Date('2026-08-18T09:00:00.000Z');

export const CATALOG_READY: Provider = {
	provide: AssertCatalogDownloadedUseCase,
	useValue: { execute: () => Promise.resolve() },
};

export interface TrainingTree {
	readonly trainings?: readonly TrainingRow[];
	readonly goals?: readonly TrainingGoalRow[];
	readonly rounds?: readonly CalibrationRoundRow[];
	readonly dealt?: readonly CalibrationPuzzleRow[];
	readonly set?: readonly TrainingPuzzleRow[];
	readonly cycles?: readonly TrainingCycleRow[];
	readonly items?: readonly CycleItemRow[];
	readonly attempts?: readonly AttemptRow[];
	readonly puzzles?: readonly PuzzleRow[];
}

export function configureTrainingDatabase(providers: Provider[] = []): TrainingRepository {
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
	TestBed.configureTestingModule({ providers });

	return TestBed.inject(TrainingRepository);
}

export async function seedTraining(
	repository: TrainingRepository,
	tree: TrainingTree,
): Promise<void> {
	await repository.upsertMany('training', tree.trainings ?? []);
	await repository.upsertMany('trainingGoal', tree.goals ?? []);
	await repository.upsertMany('calibrationRound', tree.rounds ?? []);
	await repository.upsertMany('calibrationPuzzle', tree.dealt ?? []);
	await repository.upsertMany('trainingPuzzle', tree.set ?? []);
	await repository.upsertMany('cycle', tree.cycles ?? []);
	await repository.upsertMany('cycleItem', tree.items ?? []);
	await repository.upsertMany('attempt', tree.attempts ?? []);
	await repository.upsertMany('puzzle', tree.puzzles ?? []);
}

export function training(
	status: TrainingRow['status'] = 'running',
	over: Partial<TrainingRow> = {},
): TrainingRow {
	return { uuid: TRAINING, status, createdAt: CREATED, updatedAt: UPDATED, ...over };
}

export function goal(over: Partial<TrainingGoalRow> = {}): TrainingGoalRow {
	return {
		uuid: 'goal-1',
		trainingUuid: TRAINING,
		puzzlesPerDay: 10,
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

export function round(index: number, over: Partial<CalibrationRoundRow> = {}): CalibrationRoundRow {
	return {
		uuid: `round-${index.toString()}`,
		trainingUuid: TRAINING,
		index,
		kind: 'refine',
		rating: 1500,
		outcome: 'pending',
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

export function dealt(roundUuid: string, position: number): CalibrationPuzzleRow {
	return {
		uuid: `${roundUuid}-dealt-${position.toString()}`,
		roundUuid,
		lichessId: `L${position.toString()}`,
		position,
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

export function exercise(position: number, rating = 1500): TrainingPuzzleRow {
	return {
		uuid: `set-${position.toString()}`,
		trainingUuid: TRAINING,
		lichessId: `L${position.toString()}`,
		rating,
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

export function trainingSet(size: number): TrainingPuzzleRow[] {
	return Array.from({ length: size }, (_unused, position) => exercise(position));
}

export function pass(index: number, over: Partial<TrainingCycleRow> = {}): TrainingCycleRow {
	return {
		uuid: `cycle-${index.toString()}`,
		trainingUuid: TRAINING,
		index,
		status: 'finished',
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

export function slot(cycleUuid: string, position: number): CycleItemRow {
	return {
		uuid: `${cycleUuid}-item-${position.toString()}`,
		cycleUuid,
		trainingPuzzleUuid: `set-${position.toString()}`,
		lichessId: `L${position.toString()}`,
		position,
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

export function slots(cycleUuid: string, size: number): CycleItemRow[] {
	return Array.from({ length: size }, (_unused, position) => slot(cycleUuid, position));
}

export function attempt(uuid: string, over: Partial<AttemptRow> = {}): AttemptRow {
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
		createdAt: CREATED,
		updatedAt: UPDATED,
		...over,
	};
}

export function played(items: readonly CycleItemRow[]): AttemptRow[] {
	return items.map((item) =>
		attempt(`attempt-${item.uuid}`, { cycleItemUuid: item.uuid, lichessId: item.lichessId }),
	);
}

export function puzzle(lichessId: string, rating = 1500): PuzzleRow {
	return {
		uuid: `puzzle-${lichessId}`,
		lichessId,
		fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
		moves: ['d1d8'],
		rating,
		themes: ['mateIn1'],
		createdAt: CREATED,
		updatedAt: UPDATED,
	};
}

export function puzzles(size: number, rating = 1500): PuzzleRow[] {
	return Array.from({ length: size }, (_unused, position) =>
		puzzle(`L${position.toString()}`, rating),
	);
}

export function cycleProgress(index: number, attempted: number, total = 10): CycleProgress {
	return {
		uuid: `cycle-${index.toString()}`,
		index,
		status: attempted === total ? 'finished' : 'running',
		startedAt: CREATED.toISOString(),
		attempted,
		total,
		solved: attempted,
		accuracy: 1,
		totalDurationMs: 60_000,
		averageDurationMs: 6000,
		targetDurationMs: null,
		lastAttemptAt: null,
	};
}

export function completedCycles(count: number): CycleProgress[] {
	return Array.from({ length: count }, (_unused, index) => cycleProgress(index + 1, 10));
}

export function trainingProgress(
	cycles: readonly CycleProgress[],
	suggestFinish = false,
): TrainingProgress {
	return {
		calibration: { rating: 1500, averageDurationMs: null, rounds: [] },
		setSize: 10,
		goal: null,
		estimatedFirstCycleDays: null,
		cycles,
		suggestFinish,
	};
}
