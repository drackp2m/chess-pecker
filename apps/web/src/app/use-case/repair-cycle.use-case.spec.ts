import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import {
	CYCLE,
	CycleRepairOptions,
	configureCycleRepair,
	cycle,
	set,
	slots,
	survivors,
} from '@app/testing/cycle-repair.harness';
import { RepairCycleUseCase } from '@app/use-case/repair-cycle.use-case';

function configure(options: CycleRepairOptions) {
	const harness = configureCycleRepair(options);

	return { ...harness, useCase: TestBed.inject(RepairCycleUseCase) };
}

describe('RepairCycleUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('refuses a cycle this device does not hold', async () => {
		const { useCase } = configure({ cycles: [] });

		await expect(useCase.execute(CYCLE)).rejects.toThrow('The cycle is missing from this device');
	});

	it('refuses while the set is still coming down', async () => {
		const entries = set({ 1100: 600 });
		const { useCase } = configure({ set: entries, items: survivors(entries) });

		await expect(useCase.execute(CYCLE)).rejects.toThrow(
			'The set is not fully replicated on this device',
		);
	});

	it('refuses while another cycle is in progress', async () => {
		const entries = set({ 1100: 6 });
		const { useCase } = configure({
			cycles: [cycle({ expectedItems: 6 })],
			set: entries,
			items: survivors(entries),
			running: cycle({ uuid: 'cycle-3', index: 3 }),
		});

		await expect(useCase.execute(CYCLE)).rejects.toThrow('Another cycle is in progress');
	});

	it('writes nothing when the cycle is already whole, so repeating it is harmless', async () => {
		const entries = set({ 1100: 3 });
		const { useCase, repository } = configure({
			cycles: [cycle({ expectedItems: 3 })],
			set: entries,
			items: slots(entries),
		});

		await expect(useCase.execute(CYCLE)).resolves.toMatchObject({ restoredItems: 0 });
		expect(repository.transaction).not.toHaveBeenCalled();
	});

	it('gives the cycle back a whole, valid order', async () => {
		const entries = set();
		const kept = survivors(entries);
		const { useCase, written } = configure({ set: entries, items: kept });

		const report = await useCase.execute(CYCLE);

		const positions = [...kept, ...written.cycleItem].map((item) => item.position);

		expect(report).toEqual({
			cycleUuid: CYCLE,
			expectedItems: 1000,
			storedItems: 334,
			restoredItems: 666,
		});
		expect(new Set(positions).size).toStrictEqual(1000);
		expect(Math.max(...positions)).toStrictEqual(999);
	});

	it('hands the restored positions out from the easiest exercise to the hardest', async () => {
		const entries = set();
		const { useCase, written } = configure({ set: entries, items: survivors(entries) });
		const byUuid = new Map(entries.map((entry) => [entry.uuid, entry]));

		await useCase.execute(CYCLE);

		const ratings = [...written.cycleItem]
			.sort((one, other) => one.position - other.position)
			.map((item) => byUuid.get(item.trainingPuzzleUuid)?.rating ?? 0);

		expect(ratings).toEqual([...ratings].sort((one, other) => one - other));
	});

	it('hands out every exercise the cycle was still missing, and no repeats', async () => {
		const entries = set();
		const kept = survivors(entries);
		const { useCase, written } = configure({ set: entries, items: kept });

		await useCase.execute(CYCLE);

		const used = [...kept, ...written.cycleItem].map((item) => item.trainingPuzzleUuid);

		expect(new Set(used)).toEqual(new Set(entries.map((entry) => entry.uuid)));
	});

	it('reopens the cycle and leaves the restored slots waiting to go up', async () => {
		const entries = set({ 1100: 6 });
		const { useCase, written } = configure({
			cycles: [cycle({ expectedItems: 6, status: 'finished' })],
			set: entries,
			items: survivors(entries),
		});

		await useCase.execute(CYCLE);

		expect(written.cycle).toMatchObject([{ uuid: CYCLE, status: 'running', expectedItems: 6 }]);
		expect(written.cycleItem.every((item) => undefined !== item.pendingSince)).toBe(true);
	});
});
