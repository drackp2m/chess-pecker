import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import {
	CYCLE,
	CycleRepairOptions,
	TRAINING,
	agedCycle,
	configureCycleRepair,
	cycle,
	set,
	slots,
	survivors,
} from '@app/testing/cycle-repair.harness';
import { ListPartialCyclesUseCase } from '@app/use-case/list-partial-cycles.use-case';

function configure(options: CycleRepairOptions) {
	configureCycleRepair(options);

	return TestBed.inject(ListPartialCyclesUseCase);
}

describe('ListPartialCyclesUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('has nothing to say while the set has not landed at all', async () => {
		const useCase = configure({ set: [] });

		await expect(useCase.execute(TRAINING)).resolves.toEqual([]);
	});

	it('shows the cycle but withholds the repair while the set is only half down', async () => {
		const entries = set({ 1100: 600 });
		const useCase = configure({ set: entries, items: survivors(entries) });

		await expect(useCase.execute(TRAINING)).resolves.toEqual([
			{ uuid: CYCLE, index: 2, itemCount: 1000, storedItems: 200, canRepair: false },
		]);
	});

	it('says nothing about a cycle that holds every slot it declared', async () => {
		const entries = set({ 1100: 3 });
		const useCase = configure({
			cycles: [cycle({ expectedItems: 3 })],
			set: entries,
			items: slots(entries),
		});

		await expect(useCase.execute(TRAINING)).resolves.toEqual([]);
	});

	it('lists a cycle with fewer slots than it declared, and says how many are missing', async () => {
		const entries = set();
		const useCase = configure({ set: entries, items: survivors(entries) });

		await expect(useCase.execute(TRAINING)).resolves.toEqual([
			{ uuid: CYCLE, index: 2, itemCount: 1000, storedItems: 334, canRepair: true },
		]);
	});

	it('falls back to the size of the set for a cycle older than the declared count', async () => {
		const entries = set({ 1100: 6 });
		const useCase = configure({ cycles: [agedCycle()], set: entries, items: survivors(entries) });

		await expect(useCase.execute(TRAINING)).resolves.toEqual([
			{ uuid: CYCLE, index: 2, itemCount: 6, storedItems: 2, canRepair: true },
		]);
	});
});
