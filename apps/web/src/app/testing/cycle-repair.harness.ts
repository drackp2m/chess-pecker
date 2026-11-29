import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import {
	CycleItemRow,
	TrainingCycleRow,
	TrainingPuzzleRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { TrainingRepository } from '@app/repository/training.repository';

export const TRAINING = 'training-1';

export const CYCLE = 'cycle-2';

const BORN = new Date('2026-08-01T09:00:00.000Z');

export interface CycleRepairOptions {
	readonly cycles?: readonly TrainingCycleRow[];
	readonly set?: readonly TrainingPuzzleRow[];
	readonly items?: readonly CycleItemRow[];
	readonly running?: TrainingCycleRow | undefined;
	readonly trainings?: readonly { readonly uuid: string; readonly status: string }[];
}

export interface CycleRepairWrites {
	readonly cycleItem: CycleItemRow[];
	readonly cycle: TrainingCycleRow[];
}

export function cycle(over: Partial<TrainingCycleRow> = {}): TrainingCycleRow {
	return {
		uuid: CYCLE,
		trainingUuid: TRAINING,
		index: 2,
		status: 'running',
		expectedItems: 1000,
		createdAt: BORN,
		updatedAt: BORN,
		...over,
	};
}

export function agedCycle(): TrainingCycleRow {
	const { expectedItems: _unused, ...rest } = cycle();

	return rest;
}

/** The shape of the real case: 1000 exercises over three rating blocks. */
export function set(
	sizes: Readonly<Record<number, number>> = { 1100: 344, 1200: 330, 1300: 326 },
): TrainingPuzzleRow[] {
	return Object.entries(sizes).flatMap(([rating, size]) =>
		Array.from({ length: size }, (_unused, index): TrainingPuzzleRow => ({
			uuid: `${rating}-${index.toString()}`,
			trainingUuid: TRAINING,
			lichessId: `L${rating}${index.toString()}`,
			rating: Number(rating),
			createdAt: BORN,
			updatedAt: BORN,
		})),
	);
}

export function slots(entries: readonly TrainingPuzzleRow[]): CycleItemRow[] {
	return entries.map((entry, position): CycleItemRow => ({
		uuid: `item-${position.toString()}`,
		cycleUuid: CYCLE,
		trainingPuzzleUuid: entry.uuid,
		lichessId: entry.lichessId,
		position,
		createdAt: BORN,
		updatedAt: BORN,
		syncedAt: BORN,
	}));
}

/** What survived the truncated upload: one slot out of every three, in its own position. */
export function survivors(entries: readonly TrainingPuzzleRow[]): CycleItemRow[] {
	return slots(entries).filter((item) => 0 === item.position % 3);
}

function fakeTransaction(written: CycleRepairWrites) {
	return vi.fn(
		(_stores: readonly string[], _mode: string, run: (transaction: unknown) => unknown) =>
			Promise.resolve(
				run({
					table: (name: 'cycleItem' | 'cycle') => ({
						upsert: (row: unknown) => {
							written[name].push(row as CycleItemRow & TrainingCycleRow);

							return Promise.resolve();
						},
					}),
				}),
			),
	);
}

export function configureCycleRepair(options: CycleRepairOptions = {}) {
	const written: CycleRepairWrites = { cycleItem: [], cycle: [] };
	const cycles = options.cycles ?? [cycle()];
	const repository = {
		find: vi.fn((_store: string, uuid: string) =>
			Promise.resolve(cycles.find((row) => row.uuid === uuid)),
		),
		listTrainings: vi.fn(() => Promise.resolve(options.trainings ?? [])),
		listSet: vi.fn(() => Promise.resolve(options.set ?? [])),
		countSet: vi.fn(() => Promise.resolve((options.set ?? []).length)),
		listCycles: vi.fn(() => Promise.resolve(cycles)),
		listItems: vi.fn(() => Promise.resolve(options.items ?? [])),
		countItems: vi.fn(() => Promise.resolve((options.items ?? []).length)),
		findRunningCycle: vi.fn(() => Promise.resolve(options.running)),
		transaction: fakeTransaction(written),
	};

	TestBed.resetTestingModule();
	TestBed.configureTestingModule({
		providers: [
			{ provide: TrainingRepository, useValue: repository },
			{
				provide: LocalKeyRepository,
				useValue: { getCurrentKey: (_entity: string, uuid: string) => Promise.resolve(uuid) },
			},
		],
	});

	return { repository, written };
}
