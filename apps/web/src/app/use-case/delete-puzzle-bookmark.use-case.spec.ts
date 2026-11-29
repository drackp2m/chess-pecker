import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	ATTEMPT,
	BookmarkHarnessOptions,
	LICHESS_ID,
	NOW,
	OLD,
	configureBookmarks,
	deleteRequest,
	event,
	hasPending,
	putRequest,
	remoteBookmark,
	row,
	settled,
} from '@app/testing/bookmark-sync.harness';
import { DeletePuzzleBookmarkUseCase } from '@app/use-case/delete-puzzle-bookmark.use-case';
import { PullBookmarksUseCase } from '@app/use-case/sync/pull-bookmarks.use-case';

function configure(options: BookmarkHarnessOptions = {}) {
	const harness = configureBookmarks(options);

	return { ...harness, useCase: TestBed.inject(DeletePuzzleBookmarkUseCase) };
}

describe('DeletePuzzleBookmarkUseCase', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('keeps the tombstone pending when the trip fails', async () => {
		const current = settled();
		const { stored, remote, useCase } = configure({ rows: [current] });

		remote.remove.mockRejectedValueOnce(new Error('offline'));

		await useCase.execute(current);

		const tombstone = stored.get(LICHESS_ID);

		expect(tombstone).toMatchObject({ removedAt: NOW, syncedAt: OLD });
		expect(tombstone?.history?.at(-1)?.syncedAt).toBeUndefined();
		expect(await hasPending()).toBe(true);
	});

	it('leaves a pending tombstone while logged out', async () => {
		const current = settled();
		const { stored, remote, useCase } = configure({ rows: [current], authenticated: false });

		await useCase.execute(current);

		expect(stored.get(LICHESS_ID)).toMatchObject({ removedAt: NOW, syncedAt: OLD });
		expect(remote.remove).not.toHaveBeenCalled();
		expect(await hasPending()).toBe(true);
	});

	it('keeps a row the account never saw as a pending tombstone while logged out', async () => {
		const current = row({ history: [event()] });
		const { stored, local, remote, useCase } = configure({
			rows: [current],
			authenticated: false,
		});

		await useCase.execute(current);

		const tombstone = stored.get(LICHESS_ID);

		expect(local.delete).not.toHaveBeenCalled();
		expect(tombstone).toMatchObject({ removedAt: NOW, updatedAt: NOW });
		expect(tombstone?.syncedAt).toBeUndefined();
		expect(tombstone?.history?.at(-1)).toEqual({
			uuid: expect.any(String),
			type: null,
			createdAt: NOW,
		});
		expect(remote.upsert).not.toHaveBeenCalled();
		expect(remote.remove).not.toHaveBeenCalled();
		expect(await hasPending()).toBe(true);
	});

	it('leaves a sealed tombstone and sends the removal as its own event', async () => {
		const current = settled();
		const { stored, remote, useCase } = configure({ rows: [current] });

		await useCase.execute(current, ATTEMPT);

		const tombstone = stored.get(LICHESS_ID);
		const removal = tombstone?.history?.at(-1);

		expect(tombstone).toMatchObject({ removedAt: NOW, updatedAt: NOW, syncedAt: NOW });
		expect(removal).toMatchObject({ type: null, createdAt: NOW, attemptUuid: ATTEMPT });
		expect(remote.remove).toHaveBeenCalledTimes(1);
		expect(remote.remove).toHaveBeenCalledWith(
			...deleteRequest(LICHESS_ID, removal?.uuid, ATTEMPT, NOW),
		);
	});

	it('keeps a row the account never saw as a tombstone and sends its filing first', async () => {
		const current = row({ history: [event()] });
		const { stored, local, remote, useCase } = configure({ rows: [current] });

		await useCase.execute(current, ATTEMPT);

		const tombstone = stored.get(LICHESS_ID);
		const removal = tombstone?.history?.at(-1);

		expect(local.delete).not.toHaveBeenCalled();
		expect(tombstone).toMatchObject({ removedAt: NOW, updatedAt: NOW, syncedAt: NOW });
		expect(remote.upsert).toHaveBeenCalledWith(
			...putRequest(LICHESS_ID, 'favorite', OLD, 'event-1'),
		);
		expect(remote.remove).toHaveBeenCalledWith(
			...deleteRequest(LICHESS_ID, removal?.uuid, ATTEMPT, NOW),
		);
		expect(remote.upsert.mock.invocationCallOrder[0]).toBeLessThan(
			remote.remove.mock.invocationCallOrder[0] ?? 0,
		);
		expect(await hasPending()).toBe(false);
	});

	it('starts a history for a row saved before there was one', async () => {
		const current = row();
		const { stored, remote, useCase } = configure({ rows: [current] });

		await useCase.execute(current);

		const history = stored.get(LICHESS_ID)?.history;

		expect(history).toHaveLength(1);
		expect(history?.[0]).toMatchObject({ type: null, createdAt: NOW, syncedAt: NOW });
		expect(remote.upsert).not.toHaveBeenCalled();
		expect(remote.remove).toHaveBeenCalledTimes(1);
	});

	it('does not let a pull file again what was unfiled before the account saw it', async () => {
		const current = row({ history: [event()] });
		const { stored, remote, session, useCase } = configure({
			rows: [current],
			remote: [remoteBookmark({ type: 'hard' })],
			authenticated: false,
		});

		await useCase.execute(current);
		session.set(true);
		const { rows } = await TestBed.inject(PullBookmarksUseCase).execute();

		expect(remote.remove).toHaveBeenCalledTimes(1);
		expect(rows).toHaveLength(1);
		expect(stored.get(LICHESS_ID)).toMatchObject({
			type: 'favorite',
			removedAt: NOW,
			syncedAt: NOW,
		});
		expect(await hasPending()).toBe(false);
	});
});
