import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import {
	BookmarkHarnessOptions,
	LICHESS_ID,
	NEW,
	OLD,
	configureBookmarks,
	event,
	putRequest,
	remoteBookmark,
	row,
	settled,
} from '@app/testing/bookmark-sync.harness';
import { PullBookmarksUseCase } from '@app/use-case/sync/pull-bookmarks.use-case';

function configure(options: BookmarkHarnessOptions = {}) {
	const harness = configureBookmarks(options);

	return { ...harness, useCase: TestBed.inject(PullBookmarksUseCase) };
}

describe('PullBookmarksUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('leaves this device untouched when the account cannot be reached', async () => {
		const current = row({ history: [event()] });
		const { stored, local, remote, useCase } = configure({ rows: [current] });

		remote.list.mockRejectedValueOnce(new Error('offline'));

		await expect(useCase.execute()).rejects.toThrow('offline');
		expect(local.transaction).not.toHaveBeenCalled();
		expect(local.update).not.toHaveBeenCalled();
		expect(local.upsert).not.toHaveBeenCalled();
		expect(stored.get(LICHESS_ID)).toEqual(current);
	});

	it('brings down what the account files and this device lacks', async () => {
		const { stored, useCase } = configure({ remote: [remoteBookmark()] });

		const { rows, isChanged } = await useCase.execute();

		expect(isChanged).toBe(true);
		expect(rows).toEqual([
			{ lichessId: LICHESS_ID, type: 'hard', createdAt: OLD, updatedAt: OLD, syncedAt: OLD },
		]);
		expect(stored.get(LICHESS_ID)).toEqual(rows[0]);
	});

	it('marks as removed a settled row the account no longer files', async () => {
		const current = settled({ updatedAt: NEW, syncedAt: NEW });
		const { stored, remote, useCase } = configure({ rows: [current] });

		await useCase.execute();

		expect(stored.get(LICHESS_ID)).toEqual({ ...current, removedAt: NEW });
		expect(remote.upsert).not.toHaveBeenCalled();
		expect(remote.remove).not.toHaveBeenCalled();
	});

	it('pushes what this device filed while logged out', async () => {
		const pending = row({ type: 'unclear', history: [event({ type: 'unclear' })] });
		const { remote, useCase } = configure({ rows: [pending] });

		const { rows } = await useCase.execute();

		expect(remote.upsert).toHaveBeenCalledWith(
			...putRequest(LICHESS_ID, 'unclear', OLD, 'event-1'),
		);
		expect(rows[0]?.syncedAt).toEqual(OLD);
	});

	it('takes the account version when it moved last', async () => {
		const current = settled({ type: 'easy' });
		const { stored, useCase } = configure({
			rows: [current],
			remote: [remoteBookmark({ type: 'hard', updatedAt: NEW.toISOString() })],
		});

		await useCase.execute();

		expect(stored.get(LICHESS_ID)).toMatchObject({ type: 'hard', updatedAt: NEW });
	});

	it('brings an exercise back when the account kept a filing newer than the removal', async () => {
		const tombstone = row({
			removedAt: OLD,
			history: [event({ type: null })],
		});
		const { stored, useCase } = configure({
			rows: [tombstone],
			remote: [remoteBookmark({ type: 'hard', updatedAt: NEW.toISOString() })],
		});

		await useCase.execute();

		const current = stored.get(LICHESS_ID);

		expect(current).toMatchObject({ type: 'hard', updatedAt: NEW, syncedAt: NEW });
		expect(current?.removedAt).toBeUndefined();
	});

	it('hands back every row, the ones nothing had to be done to included', async () => {
		const current = settled({ type: 'hard' });
		const { useCase } = configure({ rows: [current], remote: [remoteBookmark()] });

		expect(await useCase.execute()).toEqual({ rows: [current], isChanged: false });
	});
});
