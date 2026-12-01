import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { SyncDiscard } from '@app/definition/sync-discard.type';
import { SyncClashStore } from '@app/store/sync-clash.store';

const ATTEMPT = 'local-attempt';

const DISCARD: SyncDiscard = {
	trainingUuid: 'server-training',
	startedAt: new Date('2026-11-20T09:00:00.000Z'),
};

function configure(): SyncClashStore {
	TestBed.configureTestingModule({});

	return TestBed.inject(SyncClashStore);
}

describe('SyncClashStore', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('starts with nothing on screen and nothing discarded', () => {
		const store = configure();

		expect(store.onScreen()).toBeNull();
		expect(store.last()).toBeNull();
	});

	it('remembers the attempt sealed for the exercise on screen', () => {
		const store = configure();

		store.show(ATTEMPT);

		expect(store.onScreen()).toBe(ATTEMPT);
	});

	it('tells two discards apart even when they say the same', () => {
		const store = configure();

		store.report(DISCARD);
		store.report(DISCARD);

		expect(store.last()).toEqual({ ...DISCARD, id: 2, isOnScreen: false });
	});

	it('marks a clash of the attempt still on screen', () => {
		const store = configure();

		store.show(ATTEMPT);
		store.report({ ...DISCARD, clash: { entity: 'attempt', clientRef: ATTEMPT } });

		expect(store.last()?.isOnScreen).toBe(true);
	});

	it('does not mark a clash of another attempt', () => {
		const store = configure();

		store.show(ATTEMPT);
		store.report({ ...DISCARD, clash: { entity: 'attempt', clientRef: 'other-attempt' } });

		expect(store.last()?.isOnScreen).toBe(false);
	});

	it('does not mark a clash of another table with the same retry key', () => {
		const store = configure();

		store.show(ATTEMPT);
		store.report({ ...DISCARD, clash: { entity: 'cycleItem', clientRef: ATTEMPT } });

		expect(store.last()?.isOnScreen).toBe(false);
	});

	it('does not mark a clash that names no row', () => {
		const store = configure();

		store.show(ATTEMPT);
		store.report(DISCARD);

		expect(store.last()?.isOnScreen).toBe(false);
	});
});
