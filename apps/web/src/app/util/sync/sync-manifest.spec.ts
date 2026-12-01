import { describe, expect, it } from 'vitest';

import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { SyncableRow } from '@app/util/sync/local-record';
import {
	SENT_OPEN,
	SyncManifestBuilder,
	attemptWeight,
	isWaiting,
	listWeight,
	syncNode,
	travels,
} from '@app/util/sync/sync-manifest';

const CREATED = new Date('2026-08-11T09:00:00.000Z');
const UPDATED = new Date('2026-08-11T09:30:00.000Z');

function row(over: Partial<SyncableRow> = {}): SyncableRow {
	return { uuid: 'row-1', createdAt: CREATED, updatedAt: UPDATED, ...over };
}

function uuids(sent: ReadonlyMap<string, number>): string[] {
	return [...sent.keys()];
}

describe('syncNode', () => {
	it('hides the local uuid of a row the server does not know', () => {
		expect(syncNode(row({ clientRef: 'born-here' }))).toEqual({
			clientRef: 'born-here',
			createdAt: '2026-08-11T09:00:00.000Z',
			updatedAt: '2026-08-11T09:30:00.000Z',
		});
	});

	it('sends both keys once the row has travelled', () => {
		expect(syncNode(row({ clientRef: 'born-here', syncedAt: UPDATED }))).toMatchObject({
			uuid: 'row-1',
			clientRef: 'born-here',
		});
	});

	it('sends no retry key for a row that came down from the server', () => {
		expect(syncNode(row({ syncedAt: UPDATED }))).not.toHaveProperty('clientRef');
	});
});

describe('SyncManifestBuilder', () => {
	it('confirms nothing until something pending is added', () => {
		const builder = new SyncManifestBuilder();

		expect(builder.pending).toBe(0);
		expect(uuids(builder.build().training)).toEqual([]);
	});

	it('lists what it takes, by entity', () => {
		const builder = new SyncManifestBuilder();

		builder.add('cycle', row({ uuid: 'cycle-1', pendingSince: UPDATED }));
		builder.add('attempt', row({ uuid: 'attempt-1', pendingSince: UPDATED }));
		builder.add('attempt', row({ uuid: 'attempt-2', pendingSince: UPDATED }));

		const manifest = builder.build();

		expect(builder.pending).toBe(3);
		expect(uuids(manifest.cycle)).toEqual(['cycle-1']);
		expect(uuids(manifest.attempt)).toEqual(['attempt-1', 'attempt-2']);
	});

	it('records the updatedAt each row was sent with', () => {
		const builder = new SyncManifestBuilder();

		builder.add('training', row({ uuid: 'training-1', pendingSince: UPDATED }));

		expect(builder.build().training.get('training-1')).toBe(UPDATED.getTime());
	});

	it('lets a sealed row through without spending budget or being confirmed', () => {
		const builder = new SyncManifestBuilder();

		expect(builder.add('training', row({ syncedAt: UPDATED }))).toBe(true);
		expect(builder.pending).toBe(0);
		expect(uuids(builder.build().training)).toEqual([]);
	});

	it('is not cut while every row fits', () => {
		const builder = new SyncManifestBuilder();

		builder.add('training', row({ pendingSince: UPDATED }));

		expect(builder.isCut).toBe(false);
	});

	it('refuses the row that does not fit, and is cut from then on', () => {
		const builder = new SyncManifestBuilder();

		for (let index = 0; index < SyncPolicy.pushBatchSize; index += 1) {
			const fitted = builder.add(
				'attempt',
				row({ uuid: `a-${index.toString()}`, pendingSince: UPDATED }),
			);

			expect(fitted).toBe(true);
		}

		expect(builder.add('attempt', row({ uuid: 'over', pendingSince: UPDATED }))).toBe(false);
		expect(builder.isCut).toBe(true);
		expect(builder.add('attempt', row({ uuid: 'sealed', syncedAt: UPDATED }))).toBe(true);
		expect(builder.pending).toBe(SyncPolicy.pushBatchSize);
		expect(builder.build().attempt.has('over')).toBe(false);
	});

	it('marks a row it took as sent short of what it holds', () => {
		const builder = new SyncManifestBuilder();
		const cycle = row({ uuid: 'cycle-1', pendingSince: UPDATED });

		builder.add('cycle', cycle);
		builder.reopen('cycle', cycle);

		expect(builder.build().cycle.get('cycle-1')).toBe(SENT_OPEN);
		expect(builder.pending).toBe(1);
	});

	it('does not reopen a row it never took', () => {
		const builder = new SyncManifestBuilder();

		builder.reopen('cycle', row({ uuid: 'cycle-1', syncedAt: UPDATED }));

		expect(builder.build().cycle.has('cycle-1')).toBe(false);
	});
});

describe('isWaiting', () => {
	it('takes a row that is still to go up', () => {
		expect(isWaiting(row({ pendingSince: UPDATED }))).toBe(true);
	});

	it('leaves out a row the server already has', () => {
		expect(isWaiting(row({ syncedAt: UPDATED }))).toBe(false);
	});

	it('leaves out a row the server refused', () => {
		expect(isWaiting(row({ pendingSince: UPDATED, rejectedAt: UPDATED }))).toBe(false);
	});
});

describe('travels', () => {
	it('sends a branch that is waiting itself', () => {
		expect(travels(row({ pendingSince: UPDATED }), [])).toBe(true);
	});

	it('sends a branch that is up but names something under it', () => {
		expect(travels(row({ syncedAt: UPDATED }), [], ['a child'])).toBe(true);
	});

	it('leaves out a branch that is up with nothing under it', () => {
		expect(travels(row({ syncedAt: UPDATED }), [], [])).toBe(false);
	});
});

describe('attemptWeight', () => {
	function attempt(over: Partial<AttemptRow> = {}): AttemptRow {
		return {
			uuid: 'attempt-1',
			trainingUuid: 'training-1',
			kind: 'cycle',
			puzzleUuid: 'puzzle-1',
			lichessId: 'L-1',
			durationMs: 4000,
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

	it('weighs an empty attempt as a plain row', () => {
		expect(attemptWeight(attempt())).toBe(SyncPolicy.rowBytes);
	});

	it('grows with the moves the record carries', () => {
		const weight = attemptWeight(attempt({ record: ['e2e4', 'e7e5'] }));

		expect(weight).toBeGreaterThan(attemptWeight(attempt()));
	});

	it('grows with what was played outside the solution', () => {
		const runs = [{ at: 1, events: ['e2e4'] }];

		expect(attemptWeight(attempt({ freePlayRuns: runs }))).toBeGreaterThan(
			attemptWeight(attempt()),
		);
	});
});

describe('listWeight', () => {
	it('weighs an empty list as a plain row', () => {
		expect(listWeight([])).toBe(SyncPolicy.rowBytes);
	});

	it('grows with every exercise the list names', () => {
		expect(listWeight(['AAA11', 'BBB22'])).toBeGreaterThan(listWeight(['AAA11']));
	});
});

describe('SyncManifestBuilder, by bytes', () => {
	it('refuses a row once the bytes are spent, however few rows travelled', () => {
		const builder = new SyncManifestBuilder();
		const half = SyncPolicy.pushBatchBytes / 2;

		expect(builder.add('attempt', row({ uuid: 'a-1', pendingSince: UPDATED }), half)).toBe(true);
		expect(builder.add('attempt', row({ uuid: 'a-2', pendingSince: UPDATED }), half)).toBe(true);
		expect(builder.add('attempt', row({ uuid: 'a-3', pendingSince: UPDATED }), half)).toBe(false);
		expect(builder.pending).toBe(2);
	});

	it('takes no lighter row after a heavier one did not fit', () => {
		const builder = new SyncManifestBuilder();
		const most = SyncPolicy.pushBatchBytes - SyncPolicy.rowBytes;

		expect(builder.add('attempt', row({ uuid: 'a-1', pendingSince: UPDATED }), most)).toBe(true);
		expect(builder.add('attempt', row({ uuid: 'a-2', pendingSince: UPDATED }), most)).toBe(false);
		expect(builder.add('attempt', row({ uuid: 'a-3', pendingSince: UPDATED }))).toBe(false);
		expect(builder.pending).toBe(1);
	});

	it('sends a row heavier than the whole budget when it goes first', () => {
		const builder = new SyncManifestBuilder();
		const over = SyncPolicy.pushBatchBytes + 1;

		expect(builder.add('attempt', row({ uuid: 'a-1', pendingSince: UPDATED }), over)).toBe(true);
		expect(builder.add('attempt', row({ uuid: 'a-2', pendingSince: UPDATED }))).toBe(false);
	});
});
