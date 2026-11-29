import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CycleDifficulty } from '@app/definition/cycle-difficulty.constant';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import {
	CycleItemRow,
	TrainingCycleRow,
	TrainingPuzzleRow,
} from '@app/repository/definition/training-schema.interface';
import { TrainingLocalRepository } from '@app/repository/training-local.repository';
import { OrderCycleUseCase } from '@app/use-case/order-cycle.use-case';

const TRAINING = 'training-1';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

/** One whole tier plus the probe: whatever scores highest is alone in the second tier. */
const CROWD = CycleDifficulty.tierSize;

const RATING = 1500;

function entry(lichessId: string, rating = RATING): TrainingPuzzleRow {
	return {
		uuid: `set-${lichessId}`,
		trainingUuid: TRAINING,
		lichessId,
		rating,
		createdAt: CREATED,
		updatedAt: CREATED,
	};
}

function crowd(probe: TrainingPuzzleRow): TrainingPuzzleRow[] {
	return [
		probe,
		...Array.from({ length: CROWD }, (_unused, index) => entry(`P${index.toString()}`)),
	];
}

function bookmark(lichessId: string, over: Partial<BookmarkRow> = {}): BookmarkRow {
	return { lichessId, type: 'unclear', createdAt: CREATED, updatedAt: CREATED, ...over };
}

function previousCycle(): TrainingCycleRow {
	return {
		uuid: 'cycle-1',
		trainingUuid: TRAINING,
		index: 1,
		status: 'finished',
		createdAt: CREATED,
		updatedAt: CREATED,
	};
}

function item(lichessId: string, cycleUuid = 'cycle-1'): CycleItemRow {
	return {
		uuid: `${cycleUuid}-${lichessId}`,
		cycleUuid,
		trainingPuzzleUuid: `set-${lichessId}`,
		lichessId,
		position: 0,
		createdAt: CREATED,
		updatedAt: CREATED,
	};
}

function attempt(
	lichessId: string,
	cycleItemUuid: string,
	over: Partial<AttemptRow> = {},
): AttemptRow {
	return {
		uuid: `attempt-${cycleItemUuid}`,
		trainingUuid: TRAINING,
		kind: 'cycle',
		cycleItemUuid,
		puzzleUuid: `puzzle-${lichessId}`,
		lichessId,
		durationMs: 10_000,
		record: [],
		freePlayRuns: [],
		solved: true,
		closure: 'found',
		hintUsed: false,
		mistakeCount: 0,
		createdAt: CREATED,
		updatedAt: CREATED,
		...over,
	};
}

interface Stored {
	readonly puzzles?: readonly PuzzleRow[];
	readonly bookmarks?: readonly BookmarkRow[];
	readonly items?: readonly CycleItemRow[];
	readonly attempts?: readonly AttemptRow[];
}

function configure(stored: Stored = {}) {
	const repository = {
		findPuzzles: vi.fn((): Promise<readonly PuzzleRow[]> => Promise.resolve(stored.puzzles ?? [])),
		findAll: vi.fn(() => Promise.resolve(stored.bookmarks ?? [])),
		findAllByIndex: vi.fn((storeName: string) =>
			Promise.resolve('cycleItem' === storeName ? (stored.items ?? []) : (stored.attempts ?? [])),
		),
	};

	TestBed.configureTestingModule({
		providers: [{ provide: TrainingLocalRepository, useValue: repository }],
	});

	return { repository, useCase: TestBed.inject(OrderCycleUseCase) };
}

describe('OrderCycleUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('fails with the error of a catalogue this device could not read', async () => {
		const { repository, useCase } = configure();
		const failure = new Error('blocked');

		repository.findPuzzles.mockRejectedValue(failure);

		await expect(useCase.execute([entry('AAA11')], undefined)).rejects.toBe(failure);
	});

	it('fails with the error of a previous cycle this device could not read', async () => {
		const { repository, useCase } = configure();
		const failure = new Error('blocked');

		repository.findAllByIndex.mockRejectedValue(failure);

		await expect(useCase.execute([entry('AAA11')], previousCycle())).rejects.toBe(failure);
	});

	it('orders an empty set as an empty cycle', async () => {
		const { useCase } = configure();

		await expect(useCase.execute([], undefined)).resolves.toEqual([]);
	});

	it('places every entry of the set exactly once', async () => {
		const set = [entry('AAA11'), entry('BBB22'), entry('CCC33')];
		const { useCase } = configure();

		const order = await useCase.execute(set, undefined);

		expect(order).toHaveLength(3);
		expect(new Set(order)).toEqual(new Set(set));
	});

	it('does not look for earlier attempts when there is no previous cycle', async () => {
		const { repository, useCase } = configure();

		await useCase.execute([entry('AAA11')], undefined);

		expect(repository.findAllByIndex).not.toHaveBeenCalled();
	});

	it('reads the slots and attempts of the previous cycle', async () => {
		const { repository, useCase } = configure();

		await useCase.execute([entry('AAA11')], previousCycle());

		expect(repository.findAllByIndex).toHaveBeenCalledWith('cycleItem', 'cycleUuid', 'cycle-1');
		expect(repository.findAllByIndex).toHaveBeenCalledWith('attempt', 'trainingUuid', TRAINING);
	});

	it('sends an exercise bookmarked as unclear to the end', async () => {
		const probe = entry('PROBE');
		const { useCase } = configure({ bookmarks: [bookmark('PROBE')] });

		expect((await useCase.execute(crowd(probe), undefined)).at(-1)).toBe(probe);
	});

	it('ignores a bookmark that was removed', async () => {
		const probe = entry('PROBE', RATING + 60);
		const { useCase } = configure({
			bookmarks: [bookmark('PROBE', { type: 'easy', removedAt: CREATED })],
		});

		expect((await useCase.execute(crowd(probe), undefined)).at(-1)).toBe(probe);
	});

	it('sends an exercise failed in the previous cycle to the end', async () => {
		const probe = entry('PROBE');
		const { useCase } = configure({
			items: [item('PROBE')],
			attempts: [attempt('PROBE', 'cycle-1-PROBE', { solved: false, closure: 'revealed' })],
		});

		expect((await useCase.execute(crowd(probe), previousCycle())).at(-1)).toBe(probe);
	});

	it('ignores attempts from slots that were not in the previous cycle', async () => {
		const probe = entry('PROBE', RATING - 60);
		const { useCase } = configure({
			items: [item('PROBE')],
			attempts: [
				attempt('PROBE', 'cycle-0-PROBE', {
					solved: false,
					closure: 'revealed',
					hintUsed: true,
					mistakeCount: 3,
				}),
			],
		});

		expect((await useCase.execute(crowd(probe), previousCycle())).at(-1)).not.toBe(probe);
	});
});
