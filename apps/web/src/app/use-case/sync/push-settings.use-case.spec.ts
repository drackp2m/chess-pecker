import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	LATER,
	NEW,
	OLD,
	SettingHarnessOptions,
	configureSettings,
	remoteSetting,
	stored,
} from '@app/testing/setting-sync.harness';
import { PushSettingsUseCase } from '@app/use-case/sync/push-settings.use-case';
import { isPending } from '@app/util/setting-merge';

function configure(options: SettingHarnessOptions = {}) {
	const harness = configureSettings(options);

	return { ...harness, useCase: TestBed.inject(PushSettingsUseCase) };
}

describe('PushSettingsUseCase', () => {
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('keeps the row pending when the trip fails', async () => {
		const lift = stored('MOVE_LIFT', false, NEW);
		const { rows, remote, useCase } = configure({ rows: [lift] });

		remote.upsert.mockRejectedValueOnce(new Error('offline'));

		expect(await useCase.execute([lift])).toEqual({ settled: [], isChanged: false });
		expect(rows.get('MOVE_LIFT')).toBe(lift);
	});

	it('uploads nothing without a session, leaving the row pending', async () => {
		const lift = stored('MOVE_LIFT', false, NEW);
		const { rows, remote, useCase } = configure({ rows: [lift], authenticated: false });

		expect(await useCase.execute([lift])).toEqual({ settled: [], isChanged: false });
		expect(remote.upsert).not.toHaveBeenCalled();
		expect(isPending(rows.get('MOVE_LIFT') ?? lift)).toBe(true);
	});

	it('uploads nothing that belongs to the device', async () => {
		const version = stored('LAST_SEEN_VERSION', '1.0.0', NEW);
		const { remote, useCase } = configure({ rows: [version] });

		expect(await useCase.execute([version])).toEqual({ settled: [], isChanged: false });
		expect(remote.upsert).not.toHaveBeenCalled();
	});

	it('does not settle a row changed again while it was on its way up', async () => {
		const lift = stored('MOVE_LIFT', false, NEW);
		const again = stored('MOVE_LIFT', true, LATER);
		const { rows, remote, useCase } = configure({ rows: [lift] });

		remote.upsert.mockImplementationOnce((key, value, updatedAt) => {
			rows.set('MOVE_LIFT', again);

			return Promise.resolve(remoteSetting(key, value, updatedAt));
		});

		expect(await useCase.execute([lift])).toEqual({ settled: [], isChanged: false });
		expect(rows.get('MOVE_LIFT')).toBe(again);
	});

	it('uploads the change and settles the row with what the account answered', async () => {
		const lift = stored('MOVE_LIFT', false, NEW);
		const { rows, remote, useCase } = configure({ rows: [lift] });

		const pushed = await useCase.execute([lift]);
		const [settled] = pushed.settled;

		expect(remote.upsert).toHaveBeenCalledWith('move-lift', false, NEW);
		expect(pushed.isChanged).toBe(false);
		expect(settled).toMatchObject({ uuid: lift.uuid, payload: false, syncedAt: NEW });
		expect(rows.get('MOVE_LIFT')).toBe(settled);
	});

	it('takes the value the account kept when it was newer than the upload, and says so', async () => {
		const lift = stored('MOVE_LIFT', false, OLD);
		const { remote, useCase } = configure({ rows: [lift] });

		remote.upsert.mockResolvedValueOnce(remoteSetting('move-lift', true, NEW));

		const pushed = await useCase.execute([lift]);

		expect(pushed.isChanged).toBe(true);
		expect(pushed.settled).toEqual([expect.objectContaining({ payload: true, updatedAt: NEW })]);
	});

	it('uploads only the rows the account has not acknowledged when it is handed none', async () => {
		const { remote, useCase } = configure({
			rows: [
				stored('MOVE_ANIMATION', 'always', NEW),
				stored('MOVE_LIFT', false, OLD, OLD),
				stored('SOUND', false, NEW, OLD),
			],
		});

		await useCase.execute();

		expect(remote.upsert).toHaveBeenCalledTimes(2);
		expect(remote.upsert).toHaveBeenCalledWith('move-animation', 'always', NEW);
		expect(remote.upsert).toHaveBeenCalledWith('sound', false, NEW);
	});
});
