import { TestBed } from '@angular/core/testing';
import type { PuzzleBookmark } from '@chesspecker/api-definitions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	ATTEMPT,
	BookmarkHarnessOptions,
	LICHESS_ID,
	NEW,
	NOW,
	OLD,
	OTHER_ID,
	configureBookmarks,
	deleteRequest,
	event,
	hasPending,
	putRequest,
	remoteBookmark,
	row,
	settled,
} from '@app/testing/bookmark-sync.harness';
import { PushBookmarksUseCase } from '@app/use-case/sync/push-bookmarks.use-case';

function configure(options: BookmarkHarnessOptions = {}) {
	const harness = configureBookmarks(options);

	return { ...harness, useCase: TestBed.inject(PushBookmarksUseCase) };
}

describe('PushBookmarksUseCase', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(NOW);
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('sends nothing while logged out', async () => {
		const pending = row({ history: [event()] });
		const { stored, remote, useCase } = configure({ rows: [pending], authenticated: false });

		expect(await useCase.execute()).toEqual({ settled: [], isChanged: false });
		expect(remote.upsert).not.toHaveBeenCalled();
		expect(remote.remove).not.toHaveBeenCalled();
		expect(stored.get(LICHESS_ID)).toEqual(pending);
	});

	it('carries on with the next row when one fails, handing back only the one that went up', async () => {
		const first = row({ type: 'hard', history: [event({ type: 'hard' })] });
		const second = row({
			lichessId: OTHER_ID,
			type: 'easy',
			history: [event({ uuid: 'event-2', type: 'easy' })],
		});
		const { stored, remote, useCase } = configure({ rows: [first, second] });

		remote.upsert.mockRejectedValueOnce(new Error('offline'));

		const { settled: pushed } = await useCase.execute();

		expect(remote.upsert).toHaveBeenCalledTimes(2);
		expect(stored.get(LICHESS_ID)?.syncedAt).toBeUndefined();
		expect(stored.get(OTHER_ID)?.syncedAt).toEqual(OLD);
		expect(pushed.map((each) => each.lichessId)).toEqual([OTHER_ID]);
	});

	it('resumes after the last event that got through when a trip fails halfway', async () => {
		const pending = row({
			type: 'easy',
			updatedAt: NEW,
			history: [
				event({ uuid: 'event-1', type: 'hard', createdAt: OLD }),
				event({ uuid: 'event-2', type: 'easy', createdAt: NEW }),
			],
		});
		const { stored, remote, useCase } = configure({ rows: [pending] });

		remote.upsert
			.mockResolvedValueOnce(remoteBookmark())
			.mockRejectedValueOnce(new Error('offline'));

		await useCase.execute();

		const halfway = stored.get(LICHESS_ID);

		expect(halfway?.syncedAt).toBeUndefined();
		expect(halfway?.history?.map((each) => each.syncedAt)).toEqual([OLD, undefined]);

		await useCase.execute();

		expect(remote.upsert.mock.calls.map(([, request]) => request.params.eventUuid)).toEqual([
			'event-1',
			'event-2',
			'event-2',
		]);
		expect(await hasPending()).toBe(false);
	});

	it('sends only the rows that are pending, and nothing the second time', async () => {
		const pending = row({ type: 'hard', history: [event({ type: 'hard' })] });
		const { remote, useCase } = configure({
			rows: [pending, settled({ lichessId: OTHER_ID })],
		});

		await useCase.execute();
		await useCase.execute();

		expect(remote.upsert).toHaveBeenCalledTimes(1);
		expect(remote.upsert).toHaveBeenCalledWith(...putRequest(LICHESS_ID, 'hard', OLD, 'event-1'));
		expect(await hasPending()).toBe(false);
	});

	it('sends only the rows it is handed', async () => {
		const handed = row({ type: 'hard', history: [event({ type: 'hard' })] });
		const other = row({
			lichessId: OTHER_ID,
			history: [event({ uuid: 'event-2' })],
		});
		const { remote, useCase } = configure({ rows: [handed, other] });

		const { settled: pushed } = await useCase.execute([handed]);

		expect(remote.upsert).toHaveBeenCalledTimes(1);
		expect(remote.upsert).toHaveBeenCalledWith(...putRequest(LICHESS_ID, 'hard', OLD, 'event-1'));
		expect(pushed).toEqual([expect.objectContaining({ lichessId: LICHESS_ID, syncedAt: OLD })]);
	});

	it('sends every row without waiting for the one before', async () => {
		const first = row({ type: 'hard', history: [event({ type: 'hard' })] });
		const second = row({
			lichessId: OTHER_ID,
			type: 'easy',
			history: [event({ uuid: 'event-2', type: 'easy' })],
		});
		const { remote, useCase } = configure({ rows: [first, second] });
		let release: ((bookmark: PuzzleBookmark) => void) | undefined;

		remote.upsert.mockImplementationOnce(
			() =>
				new Promise<PuzzleBookmark>((resolve) => {
					release = resolve;
				}),
		);

		const pushing = useCase.execute();

		await vi.waitFor(() => {
			expect(remote.upsert).toHaveBeenCalledTimes(2);
		});

		release?.(remoteBookmark());
		await pushing;
	});

	it('sends every unsent event of a row in order, and only those', async () => {
		const tombstone = row({
			updatedAt: NEW,
			removedAt: NEW,
			syncedAt: OLD,
			history: [
				event({ syncedAt: OLD }),
				event({ uuid: 'event-2', type: 'hard', createdAt: OLD }),
				event({ uuid: 'event-3', type: null, createdAt: NEW, attemptUuid: ATTEMPT }),
			],
		});
		const { stored, remote, useCase } = configure({ rows: [tombstone] });

		await useCase.execute();

		expect(remote.upsert).toHaveBeenCalledTimes(1);
		expect(remote.upsert).toHaveBeenCalledWith(...putRequest(LICHESS_ID, 'hard', OLD, 'event-2'));
		expect(remote.remove).toHaveBeenCalledTimes(1);
		expect(remote.remove).toHaveBeenCalledWith(
			...deleteRequest(LICHESS_ID, 'event-3', ATTEMPT, NEW),
		);
		expect(remote.upsert.mock.invocationCallOrder[0]).toBeLessThan(
			remote.remove.mock.invocationCallOrder[0] ?? 0,
		);
		expect(stored.get(LICHESS_ID)?.syncedAt).toEqual(NEW);
	});

	it('adopts the account version when the account kept a newer filing, and says so', async () => {
		const pending = row({ type: 'hard', history: [event({ type: 'hard' })] });
		const { stored, remote, useCase } = configure({ rows: [pending] });

		remote.upsert.mockResolvedValueOnce(
			remoteBookmark({ type: 'easy', attemptUuid: ATTEMPT, updatedAt: NEW.toISOString() }),
		);

		const { isChanged } = await useCase.execute();

		expect(isChanged).toBe(true);
		expect(stored.get(LICHESS_ID)).toEqual({
			lichessId: LICHESS_ID,
			type: 'easy',
			attemptUuid: ATTEMPT,
			createdAt: OLD,
			updatedAt: NEW,
			syncedAt: NEW,
			history: [event({ type: 'hard', syncedAt: OLD })],
		});
		expect(await hasPending()).toBe(false);
	});

	it('keeps its own version when the account answers with an older one', async () => {
		const pending = row({ type: 'hard', updatedAt: NEW, history: [event({ type: 'hard' })] });
		const { stored, remote, useCase } = configure({ rows: [pending] });

		remote.upsert.mockResolvedValueOnce(remoteBookmark({ type: 'easy' }));

		const { isChanged } = await useCase.execute();

		expect(isChanged).toBe(false);
		expect(stored.get(LICHESS_ID)).toMatchObject({ type: 'hard', updatedAt: NEW, syncedAt: NEW });
	});

	it('sends the current state of a row saved before there was a history', async () => {
		const filed = row({ type: 'hard', attemptUuid: ATTEMPT });
		const removed = row({ lichessId: OTHER_ID, updatedAt: NEW, removedAt: NEW });
		const { remote, useCase } = configure({ rows: [filed, removed] });

		await useCase.execute();

		expect(remote.upsert).toHaveBeenCalledWith(
			...putRequest(LICHESS_ID, 'hard', OLD, undefined, ATTEMPT),
		);
		expect(remote.remove).toHaveBeenCalledWith(
			...deleteRequest(OTHER_ID, undefined, undefined, NEW),
		);
	});
});
