import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncProgress } from '@app/definition/sync-progress.type';
import { LocalDataRepository, NO_PENDING } from '@app/repository/local-data.repository';
import { PushAllUseCase } from '@app/use-case/sync/push-all.use-case';
import { PushBookmarksUseCase } from '@app/use-case/sync/push-bookmarks.use-case';
import { PushSettingsUseCase } from '@app/use-case/sync/push-settings.use-case';
import { PushTrainingsUseCase, SyncPushReport } from '@app/use-case/sync/push-trainings.use-case';

const PUSHED: SyncPushReport = {
	confirmed: 3,
	rejected: 1,
	pendingTrainings: 0,
	interrupted: false,
};

function configure(pushed: SyncPushReport = PUSHED) {
	const calls: string[] = [];
	const record = (name: string) =>
		vi.fn(() => {
			calls.push(name);

			return Promise.resolve({ settled: [], isChanged: false });
		});
	const trainings = { execute: vi.fn(() => Promise.resolve(pushed)) };
	const bookmarks = { execute: record('bookmarks') };
	const settings = { execute: record('settings') };

	TestBed.configureTestingModule({
		providers: [
			{ provide: PushTrainingsUseCase, useValue: trainings },
			{ provide: PushBookmarksUseCase, useValue: bookmarks },
			{ provide: PushSettingsUseCase, useValue: settings },
			{
				provide: LocalDataRepository,
				useValue: { countPendingByEntity: () => Promise.resolve(NO_PENDING) },
			},
		],
	});

	return { calls, bookmarks, settings, pushAll: TestBed.inject(PushAllUseCase) };
}

describe('PushAllUseCase', () => {
	afterEach(() => {
		vi.restoreAllMocks();
		TestBed.resetTestingModule();
	});

	it('still uploads the settings when the bookmarks could not go up', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { pushAll, bookmarks, calls } = configure();

		bookmarks.execute.mockRejectedValueOnce(new Error('offline'));

		await expect(pushAll.execute(() => undefined)).resolves.toBe(false);
		expect(calls).toEqual(['settings']);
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

		expect(reports.at(-1)).toMatchObject({ uploaded: 3, rejected: 1 });
	});

	it('says the push was cut when the trainings could not all go up', async () => {
		const { pushAll } = configure({ ...PUSHED, interrupted: true });

		await expect(pushAll.execute(() => undefined)).resolves.toBe(true);
	});

	it('uploads all three and reports what went up and what is still left', async () => {
		const { pushAll, calls } = configure();
		const reports: Partial<SyncProgress>[] = [];

		await expect(
			pushAll.execute((progress) => {
				reports.push(progress);
			}),
		).resolves.toBe(false);

		expect(calls).toEqual(['bookmarks', 'settings']);
		expect(reports).toEqual([
			{ phase: 'pushing' },
			{ uploaded: 3, rejected: 1, pendingByEntity: NO_PENDING, pending: 0 },
		]);
	});
});
