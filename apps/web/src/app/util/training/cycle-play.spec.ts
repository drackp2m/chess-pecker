import { describe, expect, it } from 'vitest';

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { TrainingCycleRow } from '@app/repository/definition/training-schema.interface';
import { findUnplayedOrdinal, isCyclePlayed } from '@app/util/training/cycle-play';

const CREATED = new Date('2026-08-01T09:00:00.000Z');

const CYCLE: TrainingCycleRow = {
	uuid: 'cycle-1',
	trainingUuid: 'training-1',
	index: 1,
	status: 'running',
	order: ['AAA11', 'BBB22', 'CCC33'],
	createdAt: CREATED,
	updatedAt: CREATED,
};

function played(ordinal: number, over: Partial<AttemptRow> = {}): AttemptRow {
	return {
		uuid: `attempt-${ordinal.toString()}`,
		trainingUuid: 'training-1',
		kind: 'cycle',
		cycleUuid: CYCLE.uuid,
		ordinal,
		puzzleUuid: 'puzzle-1',
		lichessId: CYCLE.order[ordinal] ?? 'AAA11',
		durationMs: 1000,
		record: [],
		explorations: [],
		solved: true,
		closure: 'found',
		hintUsed: false,
		mistakeCount: 0,
		createdAt: CREATED,
		updatedAt: CREATED,
		...over,
	};
}

describe('findUnplayedOrdinal', () => {
	it('hands out the first position of a cycle nobody has played', () => {
		expect(findUnplayedOrdinal(CYCLE, [])).toBe(0);
	});

	it('hands out the first gap, whatever was played after it', () => {
		expect(findUnplayedOrdinal(CYCLE, [played(0), played(2)])).toBe(1);
	});

	it('does not count what was played in another cycle', () => {
		expect(findUnplayedOrdinal(CYCLE, [played(0, { cycleUuid: 'cycle-2' })])).toBe(0);
	});

	it('does not count an attempt that names no position', () => {
		const { ordinal: _ordinal, ...unplaced } = played(0);

		expect(findUnplayedOrdinal(CYCLE, [unplaced])).toBe(0);
	});

	it('has nothing to hand out once every position is played', () => {
		expect(findUnplayedOrdinal(CYCLE, [played(0), played(1), played(2)])).toBeUndefined();
	});
});

describe('isCyclePlayed', () => {
	it('is not played while a position is left', () => {
		expect(isCyclePlayed(CYCLE, [played(0), played(1)])).toBe(false);
	});

	it('is played once every position is', () => {
		expect(isCyclePlayed(CYCLE, [played(2), played(0), played(1)])).toBe(true);
	});
});
