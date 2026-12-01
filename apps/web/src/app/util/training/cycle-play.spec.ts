import { describe, expect, it } from 'vitest';

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { TrainingCycleRow } from '@app/repository/definition/training-schema.interface';
import { findUnplayedPosition, isCyclePlayed } from '@app/util/training/cycle-play';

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

function played(position: number, over: Partial<AttemptRow> = {}): AttemptRow {
	return {
		uuid: `attempt-${position.toString()}`,
		trainingUuid: 'training-1',
		kind: 'cycle',
		cycleUuid: CYCLE.uuid,
		position,
		puzzleUuid: 'puzzle-1',
		lichessId: CYCLE.order[position] ?? 'AAA11',
		durationMs: 1000,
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

describe('findUnplayedPosition', () => {
	it('hands out the first position of a cycle nobody has played', () => {
		expect(findUnplayedPosition(CYCLE, [])).toBe(0);
	});

	it('hands out the first gap, whatever was played after it', () => {
		expect(findUnplayedPosition(CYCLE, [played(0), played(2)])).toBe(1);
	});

	it('does not count what was played in another cycle', () => {
		expect(findUnplayedPosition(CYCLE, [played(0, { cycleUuid: 'cycle-2' })])).toBe(0);
	});

	it('does not count an attempt that names no position', () => {
		const { position: _position, ...unplaced } = played(0);

		expect(findUnplayedPosition(CYCLE, [unplaced])).toBe(0);
	});

	it('has nothing to hand out once every position is played', () => {
		expect(findUnplayedPosition(CYCLE, [played(0), played(1), played(2)])).toBeUndefined();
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
