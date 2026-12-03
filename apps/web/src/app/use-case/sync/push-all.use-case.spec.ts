import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncProgress } from '@app/definition/sync-progress.type';
import { LocalDataRepository, NO_PENDING } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PushAllUseCase } from '@app/use-case/sync/push-all.use-case';
import { PushBookmarksUseCase } from '@app/use-case/sync/push-bookmarks.use-case';
import { PushGamesUseCase } from '@app/use-case/sync/push-games.use-case';
import { PushPositionsUseCase } from '@app/use-case/sync/push-positions.use-case';
import { PushSettingsUseCase } from '@app/use-case/sync/push-settings.use-case';
import { PushTrainingsUseCase, SyncPushReport } from '@app/use-case/sync/push-trainings.use-case';
import { RowPushReport } from '@app/util/sync/row-push';

const PUSHED: SyncPushReport = {
	confirmed: 3,
	rejected: 1,
	pendingTrainings: 0,
	interrupted: false,
};

const GAMES: RowPushReport = { confirmed: 2, rejected: 1, interrupted: false, waiting: 0 };

const POSITIONS: RowPushReport = { confirmed: 1, rejected: 0, interrupted: false, waiting: 0 };

function configure(
	pushed: SyncPushReport = PUSHED,
	pushedGames: RowPushReport = GAMES,
	pushedPositions: RowPushReport = POSITIONS,
) {
	const calls: string[] = [];
	const record = (name: string) =>
		vi.fn(() => {
			calls.push(name);

			return Promise.resolve({ settled: [], isChanged: false });
		});
	const isOutdated = signal(false);
	const trainings = {
		execute: vi.fn(() => {
			calls.push('trainings');

			return Promise.resolve(pushed);
		}),
	};
	const games = {
		execute: vi.fn(() => {
			calls.push('games');

			return Promise.resolve(pushedGames);
		}),
	};
	const positions = {
		execute: vi.fn(() => {
			calls.push('positions');

			return Promise.resolve(pushedPositions);
		}),
	};
	const bookmarks = { execute: record('bookmarks') };
	const settings = { execute: record('settings') };

	TestBed.configureTestingModule({
		providers: [
			{ provide: PushTrainingsUseCase, useValue: trainings },
			{ provide: PushGamesUseCase, useValue: games },
			{ provide: PushPositionsUseCase, useValue: positions },
			{ provide: PushBookmarksUseCase, useValue: bookmarks },
			{ provide: PushSettingsUseCase, useValue: settings },
			{ provide: ApiSdkService, useValue: { isOutdated } },
			{
				provide: LocalDataRepository,
				useValue: { countPendingByEntity: () => Promise.resolve(NO_PENDING) },
			},
		],
	});

	return {
		calls,
		isOutdated,
		trainings,
		games,
		positions,
		bookmarks,
		settings,
		pushAll: TestBed.inject(PushAllUseCase),
	};
}

describe('PushAllUseCase', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('sends nothing once the server has asked this web for a newer model', async () => {
		const { pushAll, isOutdated, calls } = configure();
		const reports: Partial<SyncProgress>[] = [];

		isOutdated.set(true);

		await expect(
			pushAll.execute((progress) => {
				reports.push(progress);
			}),
		).resolves.toBe('outdated');
		expect(calls).toEqual([]);
		expect(reports).toEqual([]);
	});

	it('stops after the trainings when the server asks for a newer model', async () => {
		const { pushAll, isOutdated, trainings, calls } = configure();

		trainings.execute.mockImplementationOnce(() => {
			calls.push('trainings');
			isOutdated.set(true);

			return Promise.resolve(PUSHED);
		});

		await expect(pushAll.execute(() => undefined)).resolves.toBe('outdated');
		expect(calls).toEqual(['trainings']);
	});

	it('does not upload the settings when the bookmarks met a newer model', async () => {
		const { pushAll, isOutdated, bookmarks, calls } = configure();

		bookmarks.execute.mockImplementationOnce(() => {
			calls.push('bookmarks');
			isOutdated.set(true);

			return Promise.resolve({ settled: [], isChanged: false });
		});

		await expect(pushAll.execute(() => undefined)).resolves.toBe('outdated');
		expect(calls).toEqual(['trainings', 'games', 'positions', 'bookmarks']);
	});

	it('still uploads the settings when the bookmarks could not go up', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { pushAll, bookmarks, calls } = configure();

		bookmarks.execute.mockRejectedValueOnce(new Error('offline'));

		await expect(pushAll.execute(() => undefined)).resolves.toBe('done');
		expect(calls).toEqual(['trainings', 'games', 'positions', 'settings']);
		expect(logged).toHaveBeenCalled();
	});

	it('still reports what went up when the settings could not go up', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { pushAll, settings } = configure();
		const reports: Partial<SyncProgress>[] = [];

		settings.execute.mockRejectedValueOnce(new Error('offline'));

		await pushAll.execute((progress) => {
			reports.push(progress);
		});

		expect(reports.at(-1)).toMatchObject({ uploaded: 6, rejected: 2 });
	});

	it('says the push was cut when the trainings could not all go up', async () => {
		const { pushAll } = configure({ ...PUSHED, interrupted: true });

		await expect(pushAll.execute(() => undefined)).resolves.toBe('cut');
	});

	it('says the push was cut when the games could not all go up', async () => {
		const { pushAll } = configure(PUSHED, { ...GAMES, interrupted: true });

		await expect(pushAll.execute(() => undefined)).resolves.toBe('cut');
	});

	it('says the push was cut when the positions could not all go up', async () => {
		const { pushAll } = configure(PUSHED, GAMES, { ...POSITIONS, interrupted: true });

		await expect(pushAll.execute(() => undefined)).resolves.toBe('cut');
	});

	it('goes round again while a row waits for one that has just gone up', async () => {
		const { pushAll, games, calls } = configure();
		const reports: Partial<SyncProgress>[] = [];

		games.execute.mockImplementationOnce(() => {
			calls.push('games');

			return Promise.resolve({ ...GAMES, confirmed: 0, waiting: 1 });
		});

		await pushAll.execute((progress) => {
			reports.push(progress);
		});

		expect(calls).toEqual([
			'trainings',
			'games',
			'positions',
			'games',
			'positions',
			'bookmarks',
			'settings',
		]);
		expect(reports.at(-1)).toMatchObject({ uploaded: 7, rejected: 3 });
	});

	it('does not go round again when nothing went up for the waiting rows', async () => {
		const waiting = { ...GAMES, confirmed: 0, waiting: 1 };
		const { pushAll, calls } = configure(PUSHED, waiting, { ...POSITIONS, confirmed: 0 });

		await pushAll.execute(() => undefined);

		expect(calls).toEqual(['trainings', 'games', 'positions', 'bookmarks', 'settings']);
	});

	it('does not upload the games when the trainings met a newer model', async () => {
		const { pushAll, isOutdated, trainings, games } = configure();

		trainings.execute.mockImplementationOnce(() => {
			isOutdated.set(true);

			return Promise.resolve(PUSHED);
		});

		await pushAll.execute(() => undefined);

		expect(games.execute).not.toHaveBeenCalled();
	});

	it('still uploads the positions and the bookmarks when the games could not go up', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { pushAll, games, calls } = configure();

		games.execute.mockRejectedValueOnce(new Error('offline'));

		await expect(pushAll.execute(() => undefined)).resolves.toBe('done');
		expect(calls).toEqual(['trainings', 'positions', 'bookmarks', 'settings']);
		expect(logged).toHaveBeenCalledWith('Could not upload the games', expect.any(Error));
	});

	it('uploads all five and reports what went up and what is still left', async () => {
		const { pushAll, calls } = configure();
		const reports: Partial<SyncProgress>[] = [];

		await expect(
			pushAll.execute((progress) => {
				reports.push(progress);
			}),
		).resolves.toBe('done');

		expect(calls).toEqual(['trainings', 'games', 'positions', 'bookmarks', 'settings']);
		expect(reports).toEqual([
			{ phase: 'pushing' },
			{ uploaded: 6, rejected: 2, pendingByEntity: NO_PENDING, pending: 0 },
		]);
	});
});
