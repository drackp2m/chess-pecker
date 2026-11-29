import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import {
	ATTEMPT,
	BookmarkHarnessOptions,
	LICHESS_ID,
	NEW,
	configureBookmarks,
	row,
	settled,
} from '@app/testing/bookmark-sync.harness';
import { ListBookmarksUseCase } from '@app/use-case/list-bookmarks.use-case';

function configure(options: BookmarkHarnessOptions = {}) {
	const harness = configureBookmarks(options);

	return { ...harness, useCase: TestBed.inject(ListBookmarksUseCase) };
}

describe('ListBookmarksUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('lets the failure of the device read reach the caller', async () => {
		const { local, attempts, useCase } = configure();

		local.list.mockRejectedValueOnce(new Error('the database is closed'));

		await expect(useCase.execute()).rejects.toThrow('the database is closed');
		expect(attempts.findNearestBefore).not.toHaveBeenCalled();
	});

	it('gives a history to a row saved before there was one, tied to the nearest attempt', async () => {
		const legacy = row({ type: 'hard', updatedAt: NEW });
		const { stored, attempts, useCase } = configure({
			rows: [legacy],
			nearestAttempt: ATTEMPT,
		});

		const [read] = await useCase.execute();

		expect(attempts.findNearestBefore).toHaveBeenCalledWith(LICHESS_ID, NEW);
		expect(read?.history).toEqual([
			{ uuid: expect.any(String), type: 'hard', createdAt: NEW, attemptUuid: ATTEMPT },
		]);
		expect(stored.get(LICHESS_ID)).toEqual(read);
	});

	it('gives a history with no attempt to a row no attempt came before', async () => {
		const legacy = row({ type: 'hard', updatedAt: NEW });
		const { useCase } = configure({ rows: [legacy] });

		const [read] = await useCase.execute();

		expect(read?.history).toEqual([{ uuid: expect.any(String), type: 'hard', createdAt: NEW }]);
	});

	it('leaves alone a row that already has a history', async () => {
		const current = settled();
		const { local, attempts, useCase } = configure({ rows: [current] });

		expect(await useCase.execute()).toEqual([current]);
		expect(attempts.findNearestBefore).not.toHaveBeenCalled();
		expect(local.upsert).not.toHaveBeenCalled();
	});
});
