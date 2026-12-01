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
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { AttemptDraftRow } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	CalibrationPuzzleRow,
	CalibrationRoundRow,
	CycleItemRow,
	TrainingCycleRow,
	TrainingGoalRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import {
	DISCARD_STORES,
	DiscardTransaction,
	discardPendingTree,
	dropOrphanDrafts,
	dropTree,
} from '@app/util/sync/discard-pending';
import { born } from '@app/util/sync/local-record';

const TRAINING = 'server-training';

const CREATED = new Date('2026-11-20T09:00:00.000Z');

const SYNCED = new Date('2026-11-20T09:05:00.000Z');

const CHANGED = new Date('2026-11-20T09:30:00.000Z');

type Stamped<T> = Omit<T, 'createdAt' | 'updatedAt'>;

function uploaded<T extends object>(row: Stamped<T>): T {
	return { ...row, createdAt: CREATED, updatedAt: CREATED, syncedAt: SYNCED } as T;
}

function bornHere<T extends { uuid: string }>(row: Stamped<T>): T {
	return born({ ...row, createdAt: CHANGED, updatedAt: CHANGED } as T & {
		createdAt: Date;
		updatedAt: Date;
	});
}

function training(over: Partial<TrainingRow> = {}): TrainingRow {
	return { ...uploaded<TrainingRow>({ uuid: TRAINING, status: 'running' }), ...over };
}

function round(uuid: string): Stamped<CalibrationRoundRow> {
	return {
		uuid,
		trainingUuid: TRAINING,
		index: 1,
		kind: 'refine',
		rating: 1500,
		outcome: 'pending',
	};
}

function dealt(uuid: string, roundUuid: string): Stamped<CalibrationPuzzleRow> {
	return { uuid, roundUuid, lichessId: 'AAA11', position: 0 };
}

function cycle(uuid: string): Stamped<TrainingCycleRow> {
	return { uuid, trainingUuid: TRAINING, index: 1, status: 'running' };
}

function item(uuid: string, cycleUuid: string): Stamped<CycleItemRow> {
	return { uuid, cycleUuid, trainingPuzzleUuid: 'set-1', lichessId: 'AAA11', position: 0 };
}

function attempt(uuid: string, slot: Partial<AttemptRow>): Stamped<AttemptRow> {
	return {
		uuid,
		trainingUuid: TRAINING,
		kind: undefined === slot.roundUuid ? 'cycle' : 'calibration',
		puzzleUuid: 'puzzle-AAA11',
		lichessId: 'AAA11',
		durationMs: 4000,
		record: [],
		freePlayRuns: [],
		solved: true,
		closure: 'found',
		hintUsed: false,
		mistakeCount: 0,
		...slot,
	};
}

function draft(slot: Pick<AttemptDraftRow, 'roundUuid' | 'cycleItemUuid'>): AttemptDraftRow {
	const slotId = slot.cycleItemUuid ?? `${TRAINING}/${slot.roundUuid ?? ''}/puzzle-AAA11`;

	return {
		slotId,
		uuid: `draft-${slotId}`,
		trainingUuid: TRAINING,
		kind: undefined === slot.cycleItemUuid ? 'calibration' : 'cycle',
		...slot,
		puzzleUuid: 'puzzle-AAA11',
		lichessId: 'AAA11',
		durationMs: 1000,
		record: [],
		freePlayRuns: [],
		hintUsed: false,
		mistakeCount: 0,
		createdAt: CHANGED,
		updatedAt: CHANGED,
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

	const repository = TestBed.inject(LocalDataRepository);
	const run = (write: (transaction: DiscardTransaction) => Promise<void>): Promise<void> =>
		repository.transaction(DISCARD_STORES, 'readwrite', write);

	return { repository, run };
}

describe('discard-pending', () => {
	let context: ReturnType<typeof configure>;

	beforeEach(() => {
		context = configure();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
	});

	describe('discardPendingTree', () => {
		const discard = (): Promise<void> =>
			context.run((transaction) => discardPendingTree(transaction, TRAINING));

		it('does nothing for a training this device does not hold', async () => {
			await context.repository.upsert('cycle', bornHere<TrainingCycleRow>(cycle('local-cycle')));

			await discard();

			await expect(context.repository.find('cycle', 'local-cycle')).resolves.toBeDefined();
		});

		it('drops the whole tree of a training never uploaded', async () => {
			await context.repository.upsert(
				'training',
				bornHere<TrainingRow>({ uuid: TRAINING, status: 'running' }),
			);
			await context.repository.upsert('cycle', bornHere<TrainingCycleRow>(cycle('local-cycle')));

			await discard();

			await expect(context.repository.find('training', TRAINING)).resolves.toBeUndefined();
			await expect(context.repository.find('cycle', 'local-cycle')).resolves.toBeUndefined();
		});

		it('lets the copy up there win over a row uploaded and changed here', async () => {
			await context.repository.upsert(
				'training',
				training({ status: 'finished', updatedAt: CHANGED, pendingSince: CHANGED }),
			);

			await discard();

			await expect(context.repository.find('training', TRAINING)).resolves.toEqual(
				training({ status: 'finished', updatedAt: CHANGED }),
			);
		});

		it('keeps what was uploaded and not changed since', async () => {
			const goal = uploaded<TrainingGoalRow>({
				uuid: 'goal',
				trainingUuid: TRAINING,
				puzzlesPerDay: 20,
			});

			await context.repository.upsert('training', training());
			await context.repository.upsert('trainingGoal', goal);

			await discard();

			await expect(context.repository.find('trainingGoal', 'goal')).resolves.toEqual(goal);
		});

		it('drops what was born here and never uploaded', async () => {
			await context.repository.upsert('training', training());
			await context.repository.upsert(
				'trainingGoal',
				bornHere<TrainingGoalRow>({
					uuid: 'local-goal',
					trainingUuid: TRAINING,
					puzzlesPerDay: 10,
				}),
			);

			await discard();

			await expect(context.repository.find('trainingGoal', 'local-goal')).resolves.toBeUndefined();
		});

		it('drops a round never uploaded, with what it dealt and what was played in it', async () => {
			await context.repository.upsert('training', training());
			await context.repository.upsert(
				'calibrationRound',
				bornHere<CalibrationRoundRow>(round('local-round')),
			);
			await context.repository.upsert(
				'calibrationPuzzle',
				uploaded<CalibrationPuzzleRow>(dealt('dealt', 'local-round')),
			);
			await context.repository.upsert(
				'attempt',
				uploaded<AttemptRow>(attempt('played', { roundUuid: 'local-round' })),
			);

			await discard();

			await expect(
				context.repository.find('calibrationRound', 'local-round'),
			).resolves.toBeUndefined();
			await expect(context.repository.find('calibrationPuzzle', 'dealt')).resolves.toBeUndefined();
			await expect(context.repository.find('attempt', 'played')).resolves.toBeUndefined();
		});

		it('drops a cycle never uploaded, with its slots and what was played in them', async () => {
			await context.repository.upsert('training', training());
			await context.repository.upsert('cycle', bornHere<TrainingCycleRow>(cycle('local-cycle')));
			await context.repository.upsert(
				'cycleItem',
				uploaded<CycleItemRow>(item('slot', 'local-cycle')),
			);
			await context.repository.upsert(
				'attempt',
				uploaded<AttemptRow>(attempt('played', { cycleItemUuid: 'slot' })),
			);

			await discard();

			await expect(context.repository.find('cycle', 'local-cycle')).resolves.toBeUndefined();
			await expect(context.repository.find('cycleItem', 'slot')).resolves.toBeUndefined();
			await expect(context.repository.find('attempt', 'played')).resolves.toBeUndefined();
		});

		it('drops a slot never uploaded in a cycle that was, with what was played in it', async () => {
			await context.repository.upsert('training', training());
			await context.repository.upsert('cycle', uploaded<TrainingCycleRow>(cycle('cycle')));
			await context.repository.upsert(
				'cycleItem',
				bornHere<CycleItemRow>(item('local-slot', 'cycle')),
			);
			await context.repository.upsert(
				'attempt',
				uploaded<AttemptRow>(attempt('played', { cycleItemUuid: 'local-slot' })),
			);

			await discard();

			await expect(context.repository.find('cycle', 'cycle')).resolves.toBeDefined();
			await expect(context.repository.find('cycleItem', 'local-slot')).resolves.toBeUndefined();
			await expect(context.repository.find('attempt', 'played')).resolves.toBeUndefined();
		});

		it('drops the attempts not uploaded yet and keeps those that were', async () => {
			await context.repository.upsert('training', training());
			await context.repository.upsert('cycle', uploaded<TrainingCycleRow>(cycle('cycle')));
			await context.repository.upsert('cycleItem', uploaded<CycleItemRow>(item('slot', 'cycle')));
			await context.repository.upsert(
				'attempt',
				bornHere<AttemptRow>(attempt('local-attempt', { cycleItemUuid: 'slot' })),
			);
			await context.repository.upsert(
				'attempt',
				uploaded<AttemptRow>(attempt('attempt', { cycleItemUuid: 'other-slot' })),
			);

			await discard();

			await expect(context.repository.find('attempt', 'local-attempt')).resolves.toBeUndefined();
			await expect(context.repository.find('attempt', 'attempt')).resolves.toBeDefined();
		});

		it('keeps how far the history of the training came down', async () => {
			await context.repository.upsert('training', training());
			await context.repository.upsert('attemptCursor', {
				trainingUuid: TRAINING,
				cursor: 'last-attempt',
				updatedAt: SYNCED,
			});

			await discard();

			await expect(context.repository.find('attemptCursor', TRAINING)).resolves.toMatchObject({
				cursor: 'last-attempt',
			});
		});
	});

	describe('dropTree', () => {
		it('drops every row, draft and cursor of the training, and nothing of another', async () => {
			const other: TrainingCycleRow = {
				...uploaded<TrainingCycleRow>(cycle('other-cycle')),
				trainingUuid: 'other',
			};

			await context.repository.upsert('training', training());
			await context.repository.upsert('cycle', uploaded<TrainingCycleRow>(cycle('cycle')));
			await context.repository.upsert('cycle', other);
			await context.repository.upsert('cycleItem', uploaded<CycleItemRow>(item('slot', 'cycle')));
			await context.repository.upsert('attemptDraft', draft({ cycleItemUuid: 'slot' }));
			await context.repository.upsert('attemptCursor', {
				trainingUuid: TRAINING,
				cursor: 'last-attempt',
				updatedAt: SYNCED,
			});

			await context.run((transaction) => dropTree(transaction, TRAINING));

			await expect(context.repository.find('training', TRAINING)).resolves.toBeUndefined();
			await expect(context.repository.find('cycle', 'cycle')).resolves.toBeUndefined();
			await expect(context.repository.find('cycleItem', 'slot')).resolves.toBeUndefined();
			await expect(context.repository.find('attemptDraft', 'slot')).resolves.toBeUndefined();
			await expect(context.repository.find('attemptCursor', TRAINING)).resolves.toBeUndefined();
			await expect(context.repository.find('cycle', 'other-cycle')).resolves.toEqual(other);
		});
	});

	describe('dropOrphanDrafts', () => {
		it('drops the drafts whose slot is gone and keeps the rest', async () => {
			const kept = draft({ cycleItemUuid: 'slot' });
			const roundKept = draft({ roundUuid: 'round' });

			await context.repository.upsert('cycleItem', uploaded<CycleItemRow>(item('slot', 'cycle')));
			await context.repository.upsert(
				'calibrationRound',
				uploaded<CalibrationRoundRow>(round('round')),
			);
			await context.repository.upsert('attemptDraft', kept);
			await context.repository.upsert('attemptDraft', roundKept);
			await context.repository.upsert('attemptDraft', draft({ cycleItemUuid: 'gone-slot' }));
			await context.repository.upsert('attemptDraft', draft({ roundUuid: 'gone-round' }));

			await context.run((transaction) => dropOrphanDrafts(transaction, TRAINING));

			await expect(context.repository.list('attemptDraft')).resolves.toEqual(
				expect.arrayContaining([kept, roundKept]),
			);
			await expect(context.repository.count('attemptDraft')).resolves.toBe(2);
		});
	});
});
