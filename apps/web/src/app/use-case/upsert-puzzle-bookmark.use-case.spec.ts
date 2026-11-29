import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	ATTEMPT,
	BookmarkHarnessOptions,
	LICHESS_ID,
	NEW,
	NOW,
	OLD,
	configureBookmarks,
	hasPending,
	putRequest,
	settled,
} from '@app/testing/bookmark-sync.harness';
import { UpsertPuzzleBookmarkUseCase } from '@app/use-case/upsert-puzzle-bookmark.use-case';

function configure(options: BookmarkHarnessOptions = {}) {
	const harness = configureBookmarks(options);

	return { ...harness, useCase: TestBed.inject(UpsertPuzzleBookmarkUseCase) };
}

describe('UpsertPuzzleBookmarkUseCase', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('keeps the row pending when the trip fails', async () => {
		const { stored, remote, useCase } = configure();

		remote.upsert.mockRejectedValueOnce(new Error('offline'));

		const saved = await useCase.execute(LICHESS_ID, undefined, 'hard');

		expect(saved.syncedAt).toBeUndefined();
		expect(stored.get(LICHESS_ID)?.type).toBe('hard');
		expect(await hasPending()).toBe(true);
	});

	it('writes the row on this device and leaves it pending while logged out', async () => {
		const { stored, remote, useCase } = configure({ authenticated: false });

		const saved = await useCase.execute(LICHESS_ID, undefined, 'hard', ATTEMPT);

		expect(saved).toMatchObject({
			lichessId: LICHESS_ID,
			type: 'hard',
			attemptUuid: ATTEMPT,
			createdAt: NOW,
			updatedAt: NOW,
		});
		expect(saved.syncedAt).toBeUndefined();
		expect(saved.history).toEqual([
			{ uuid: expect.any(String), type: 'hard', createdAt: NOW, attemptUuid: ATTEMPT },
		]);
		expect(stored.get(LICHESS_ID)).toEqual(saved);
		expect(remote.upsert).not.toHaveBeenCalled();
		expect(await hasPending()).toBe(true);
	});

	it('sends the filing as its own event and seals the row', async () => {
		const { stored, remote, useCase } = configure();

		const saved = await useCase.execute(LICHESS_ID, undefined, 'hard', ATTEMPT);
		const [filing] = saved.history ?? [];

		expect(remote.upsert).toHaveBeenCalledTimes(1);
		expect(remote.upsert).toHaveBeenCalledWith(
			...putRequest(LICHESS_ID, 'hard', NOW, filing?.uuid, ATTEMPT),
		);
		expect(saved.syncedAt).toEqual(NOW);
		expect(filing?.syncedAt).toEqual(NOW);
		expect(stored.get(LICHESS_ID)).toEqual(saved);
		expect(await hasPending()).toBe(false);
	});

	it('moves an exercise already filed, keeping when it was first filed and its history', async () => {
		const current = settled();
		const { useCase } = configure({ rows: [current] });

		const saved = await useCase.execute(LICHESS_ID, current, 'easy');

		expect(saved.type).toBe('easy');
		expect(saved.createdAt).toEqual(OLD);
		expect(saved.history?.map((each) => each.type)).toEqual(['favorite', 'easy']);
		expect(saved.history?.[0]).toEqual(current.history?.[0]);
	});

	it('files again an exercise that was unfiled without carrying the tombstone along', async () => {
		const current = settled({ updatedAt: NEW, removedAt: NEW, syncedAt: NEW });
		const { stored, useCase } = configure({ rows: [current] });

		const saved = await useCase.execute(LICHESS_ID, current, 'hard');

		expect(saved.removedAt).toBeUndefined();
		expect(stored.get(LICHESS_ID)?.removedAt).toBeUndefined();
	});
});
