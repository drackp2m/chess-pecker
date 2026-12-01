import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CycleDifficulty } from '@app/definition/cycle-difficulty.constant';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { TrainingCycleRow } from '@app/repository/definition/training-schema.interface';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { OrderCycleUseCase } from '@app/use-case/order-cycle.use-case';

const TRAINING = 'training-1';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

/** One whole tier plus the probe: whatever scores highest is alone in the second tier. */
const CROWD = CycleDifficulty.tierSize;

const RATING = 1500;

function entry(lichessId: string, rating = RATING): PuzzleRow {
	return {
		uuid: `puzzle-${lichessId}`,
		lichessId,
		fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
		moves: ['d1d8'],
		rating,
		themes: ['mateIn1'],
		createdAt: CREATED,
		updatedAt: CREATED,
	};
}

function crowd(probe: PuzzleRow): PuzzleRow[] {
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
		order: ['PROBE'],
		createdAt: CREATED,
		updatedAt: CREATED,
	};
}

function attempt(lichessId: string, over: Partial<AttemptRow> = {}): AttemptRow {
	return {
		uuid: `attempt-${lichessId}`,
		trainingUuid: TRAINING,
		kind: 'cycle',
		cycleUuid: 'cycle-1',
		position: 0,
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
	readonly bookmarks?: readonly BookmarkRow[];
	readonly attempts?: readonly AttemptRow[];
}

function configure(stored: Stored = {}) {
	const repository = { list: vi.fn(() => Promise.resolve(stored.bookmarks ?? [])) };
	const attempts = {
		listCycleAttempts: vi.fn((): Promise<readonly AttemptRow[]> =>
			Promise.resolve(stored.attempts ?? []),
		),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: TrainingRepository, useValue: repository },
			{ provide: PuzzleAttemptRepository, useValue: attempts },
		],
	});

	return { repository, attempts, useCase: TestBed.inject(OrderCycleUseCase) };
}

describe('OrderCycleUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('fails with the error of a previous cycle this device could not read', async () => {
		const { attempts, useCase } = configure();
		const failure = new Error('blocked');

		attempts.listCycleAttempts.mockRejectedValue(failure);

		await expect(useCase.execute([entry('AAA11')], previousCycle())).rejects.toBe(failure);
	});

	it('fails with the error of bookmarks this device could not read', async () => {
		const { repository, useCase } = configure();
		const failure = new Error('blocked');

		repository.list.mockRejectedValue(failure);

		await expect(useCase.execute([entry('AAA11')], undefined)).rejects.toBe(failure);
	});

	it('orders an empty set as an empty cycle', async () => {
		const { useCase } = configure();

		await expect(useCase.execute([], undefined)).resolves.toEqual([]);
	});

	it('places every exercise of the set exactly once, by its lichessId', async () => {
		const set = [entry('AAA11'), entry('BBB22'), entry('CCC33')];
		const { useCase } = configure();

		const order = await useCase.execute(set, undefined);

		expect(order).toHaveLength(3);
		expect(new Set(order)).toEqual(new Set(['AAA11', 'BBB22', 'CCC33']));
	});

	it('does not look for earlier attempts when there is no previous cycle', async () => {
		const { attempts, useCase } = configure();

		await useCase.execute([entry('AAA11')], undefined);

		expect(attempts.listCycleAttempts).not.toHaveBeenCalled();
	});

	it('reads the attempts of the previous cycle', async () => {
		const { attempts, useCase } = configure();

		await useCase.execute([entry('AAA11')], previousCycle());

		expect(attempts.listCycleAttempts).toHaveBeenCalledWith('cycle-1');
	});

	it('sends an exercise bookmarked as unclear to the end', async () => {
		const { useCase } = configure({ bookmarks: [bookmark('PROBE')] });

		expect((await useCase.execute(crowd(entry('PROBE')), undefined)).at(-1)).toBe('PROBE');
	});

	it('ignores a bookmark that was removed', async () => {
		const { useCase } = configure({
			bookmarks: [bookmark('PROBE', { type: 'easy', removedAt: CREATED })],
		});

		const order = await useCase.execute(crowd(entry('PROBE', RATING + 60)), undefined);

		expect(order.at(-1)).toBe('PROBE');
	});

	it('sends an exercise failed in the previous cycle to the end', async () => {
		const { useCase } = configure({
			attempts: [attempt('PROBE', { solved: false, closure: 'revealed' })],
		});

		expect((await useCase.execute(crowd(entry('PROBE')), previousCycle())).at(-1)).toBe('PROBE');
	});

	it('scores by the rating the catalogue gives each exercise', async () => {
		const { useCase } = configure();

		const order = await useCase.execute(crowd(entry('PROBE', RATING + 600)), undefined);

		expect(order.at(-1)).toBe('PROBE');
	});
});
