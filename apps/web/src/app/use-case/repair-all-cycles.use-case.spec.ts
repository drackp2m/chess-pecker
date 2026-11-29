import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	CYCLE,
	CycleRepairOptions,
	TRAINING,
	configureCycleRepair,
	cycle,
	set,
	survivors,
} from '@app/testing/cycle-repair.harness';
import { RepairAllCyclesUseCase } from '@app/use-case/repair-all-cycles.use-case';

const RUNNING = [{ uuid: TRAINING, status: 'running' }];

function configure(options: CycleRepairOptions) {
	const harness = configureCycleRepair(options);

	return { ...harness, useCase: TestBed.inject(RepairAllCyclesUseCase) };
}

describe('RepairAllCyclesUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('swallows a cycle it cannot repair instead of dropping the pass', async () => {
		const entries = set({ 1100: 6 });
		const reported = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const { useCase } = configure({
			cycles: [cycle({ expectedItems: 6 })],
			set: entries,
			items: survivors(entries),
			running: cycle({ uuid: 'cycle-3', index: 3 }),
			trainings: RUNNING,
		});

		await expect(useCase.execute()).resolves.toEqual([]);
		expect(reported).toHaveBeenCalledWith(
			'Could not repair the cycle `cycle-2`',
			expect.objectContaining({ message: 'Another cycle is in progress' }),
		);

		reported.mockRestore();
	});

	it('leaves alone a training that is no longer in play', async () => {
		const entries = set({ 1100: 6 });
		const { useCase, written } = configure({
			cycles: [cycle({ expectedItems: 6 })],
			set: entries,
			items: survivors(entries),
			trainings: [{ uuid: TRAINING, status: 'cancelled' }],
		});

		await expect(useCase.execute()).resolves.toEqual([]);
		expect(written.cycleItem).toHaveLength(0);
	});

	it('waits instead of repairing while the set is still coming down', async () => {
		const entries = set({ 1100: 600 });
		const { useCase, written } = configure({
			set: entries,
			items: survivors(entries),
			trainings: RUNNING,
		});

		await expect(useCase.execute()).resolves.toEqual([]);
		expect(written.cycleItem).toHaveLength(0);
	});

	it('puts a truncated cycle back without anybody asking for it', async () => {
		const entries = set({ 1100: 6 });
		const { useCase, written } = configure({
			cycles: [cycle({ expectedItems: 6 })],
			set: entries,
			items: survivors(entries),
			trainings: RUNNING,
		});

		await expect(useCase.execute()).resolves.toEqual([
			{ cycleUuid: CYCLE, expectedItems: 6, storedItems: 2, restoredItems: 4 },
		]);
		expect(written.cycleItem).toHaveLength(4);
	});

	it('sees the truncation the declared count hid, because the set is the size that counts', async () => {
		const entries = set({ 1100: 6 });
		const { useCase } = configure({
			cycles: [cycle({ expectedItems: 2 })],
			set: entries,
			items: survivors(entries),
			trainings: RUNNING,
		});

		await expect(useCase.execute()).resolves.toMatchObject([
			{ expectedItems: 6, restoredItems: 4 },
		]);
	});
});
