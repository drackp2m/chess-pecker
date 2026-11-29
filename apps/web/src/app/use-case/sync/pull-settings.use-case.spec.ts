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
import { PullSettingsUseCase } from '@app/use-case/sync/pull-settings.use-case';
import { isPending } from '@app/util/setting-merge';

function configure(options: SettingHarnessOptions = {}) {
	const harness = configureSettings(options);

	return { ...harness, useCase: TestBed.inject(PullSettingsUseCase) };
}

describe('PullSettingsUseCase', () => {
	beforeEach(() => {
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('lets the failure of the account read reach the caller', async () => {
		const { remote, local, useCase } = configure();

		remote.list.mockRejectedValueOnce(new Error('offline'));

		await expect(useCase.execute()).rejects.toThrow('offline');
		expect(local.transaction).not.toHaveBeenCalled();
	});

	it('does not overwrite a choice made on the device while the account was read', async () => {
		const { rows, local, useCase } = configure({
			rows: [stored('MOVE_LIFT', true, OLD, OLD)],
			remote: [remoteSetting('move-lift', true, NEW)],
		});
		const choice = stored('MOVE_LIFT', false, LATER);

		local.list.mockImplementationOnce(() => {
			const read = [...rows.values()];

			rows.set('MOVE_LIFT', choice);

			return Promise.resolve(read);
		});

		const pulled = await useCase.execute();

		expect(pulled.isChanged).toBe(false);
		expect(rows.get('MOVE_LIFT')).toBe(choice);
	});

	it('brings the account settings back to a device that lost them', async () => {
		const { rows, remote, useCase } = configure({
			remote: [
				remoteSetting('move-animation', 'always', NEW),
				remoteSetting('move-lift', false, NEW),
			],
		});

		const pulled = await useCase.execute();

		expect(pulled.isChanged).toBe(true);
		expect(rows.get('MOVE_ANIMATION')).toMatchObject({ payload: 'always', syncedAt: NEW });
		expect(rows.get('MOVE_LIFT')).toMatchObject({ payload: false, syncedAt: NEW });
		expect(pulled.rows.map((row) => row.type)).toStrictEqual(['MOVE_ANIMATION', 'MOVE_LIFT']);
		expect(remote.upsert).not.toHaveBeenCalled();
	});

	it('uploads what the device chose before the account held anything', async () => {
		const { rows, remote, useCase } = configure({
			rows: [stored('MOVE_ANIMATION', 'always', OLD), stored('MOVE_LIFT', false, OLD)],
		});

		const pulled = await useCase.execute();

		expect(pulled.isChanged).toBe(false);
		expect(remote.upsert).toHaveBeenCalledWith('move-animation', 'always', OLD);
		expect(remote.upsert).toHaveBeenCalledWith('move-lift', false, OLD);
		expect([...rows.values()].some(isPending)).toBe(false);
	});

	it('keeps a change the device made after the one the account holds', async () => {
		const { rows, remote, useCase } = configure({
			rows: [stored('MOVE_LIFT', false, NEW)],
			remote: [remoteSetting('move-lift', true, OLD)],
		});

		await useCase.execute();

		expect(remote.upsert).toHaveBeenCalledWith('move-lift', false, NEW);
		expect(rows.get('MOVE_LIFT')).toMatchObject({ payload: false, syncedAt: NEW });
	});

	it('reports a change when the account answers an upload with a newer value', async () => {
		const { rows, remote, useCase } = configure({
			rows: [stored('MOVE_LIFT', false, OLD)],
		});

		remote.upsert.mockResolvedValueOnce(remoteSetting('move-lift', true, LATER));

		const pulled = await useCase.execute();

		expect(pulled.isChanged).toBe(true);
		expect(rows.get('MOVE_LIFT')).toMatchObject({ payload: true, syncedAt: LATER });
	});

	it('reports nothing when the device already holds what the account does', async () => {
		const { remote, useCase } = configure({
			rows: [stored('MOVE_LIFT', false, NEW, NEW)],
			remote: [remoteSetting('move-lift', false, NEW)],
		});

		const pulled = await useCase.execute();

		expect(pulled.isChanged).toBe(false);
		expect(remote.upsert).not.toHaveBeenCalled();
	});
});
