import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AttemptRepository } from '@app/repository/attempt.repository';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import {
	CalibrationPuzzleRow,
	CycleItemRow,
	TrainingCycleRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { TrainingLocalRepository } from '@app/repository/training-local.repository';
import { ListTrainingHistoryUseCase } from '@app/use-case/list-training-history.use-case';
import { LocalCycleUseCase } from '@app/use-case/local-cycle.use-case';

const TRAINING = 'training-1';

const CYCLE = {
	uuid: 'cycle-2',
	index: 2,
	status: 'running',
	createdAt: new Date('2026-08-11T09:00:00.000Z'),
} as TrainingCycleRow;

const WHOLE_CYCLE = { ...CYCLE, expectedItems: 2 } as TrainingCycleRow;

const EARLIER_CYCLE = {
	uuid: 'cycle-1',
	index: 1,
	status: 'finished',
	createdAt: new Date('2026-08-01T09:00:00.000Z'),
} as TrainingCycleRow;

function row(over: Partial<AttemptRow> = {}): AttemptRow {
	return {
		uuid: `attempt-${over.cycleItemUuid ?? over.roundUuid ?? 'x'}`,
		trainingUuid: TRAINING,
		kind: 'cycle',
		cycleItemUuid: 'item-1',
		puzzleUuid: 'puzzle-1',
		lichessId: 'AAA11',
		durationMs: 1000,
		record: ['g8h8'],
		freePlayRuns: [],
		solved: true,
		closure: 'found',
		hintUsed: false,
		mistakeCount: 0,
		createdAt: new Date('2026-08-11T10:00:00.000Z'),
		updatedAt: new Date('2026-08-11T10:00:30.000Z'),
		...over,
	};
}

function puzzleRow(lichessId: string): PuzzleRow {
	return {
		uuid: `uuid-${lichessId}`,
		lichessId,
		fen: '6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1',
		moves: ['g8h8', 'a1a8'],
		rating: 1500,
		themes: ['backRankMate'],
		createdAt: new Date('2026-08-01T00:00:00.000Z'),
		updatedAt: new Date('2026-08-01T00:00:00.000Z'),
	};
}

function item(uuid: string, position: number): CycleItemRow {
	return { uuid, position, cycleUuid: CYCLE.uuid } as CycleItemRow;
}

function dealt(lichessId: string, position: number, roundUuid: string): CalibrationPuzzleRow {
	return { lichessId, position, roundUuid } as CalibrationPuzzleRow;
}

const DEFAULT_ITEMS = [item('item-1', 0), item('item-2', 1)];

function configure(
	rows: readonly AttemptRow[],
	options: {
		cycles?: readonly TrainingCycleRow[];
		items?: readonly CycleItemRow[];
		dealt?: readonly CalibrationPuzzleRow[];
		setSize?: number;
	} = {},
) {
	const puzzles = new Map(
		rows.map((stored) => [stored.lichessId, puzzleRow(stored.lichessId)] as const),
	);
	const cycles = {
		listCycles: vi.fn().mockResolvedValue(options.cycles ?? [CYCLE]),
		listItems: vi.fn().mockResolvedValue(options.items ?? DEFAULT_ITEMS),
		countSet: vi.fn().mockResolvedValue(options.setSize ?? 0),
	};
	const local = {
		findAllByIndex: vi.fn().mockResolvedValue(options.dealt ?? []),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: AttemptRepository, useValue: { findAllByIndex: vi.fn().mockResolvedValue(rows) } },
			{
				provide: PuzzleRepository,
				useValue: {
					find: vi.fn((_store: string, key: string) => Promise.resolve(puzzles.get(key))),
				},
			},
			{ provide: TrainingLocalRepository, useValue: local },
			{ provide: LocalCycleUseCase, useValue: cycles },
			{
				provide: LocalKeyRepository,
				useValue: { current: (_entity: string, uuid: string) => Promise.resolve(uuid) },
			},
		],
	});

	return { cycles, local, puzzles, history: TestBed.inject(ListTrainingHistoryUseCase) };
}

describe('ListTrainingHistoryUseCase', () => {
	beforeEach(() => {
		TestBed.resetTestingModule();
	});

	it('fails with the error of a pass this device could not read', async () => {
		const { cycles, history } = configure([]);
		const failure = new Error('blocked');

		cycles.listCycles.mockRejectedValue(failure);

		await expect(history.execute({ trainingUuid: TRAINING, kind: 'cycle' })).rejects.toBe(failure);
	});

	it('lists what the pass has finished, oldest first', async () => {
		const { history } = configure([
			row({
				cycleItemUuid: 'item-2',
				lichessId: 'BBB22',
				updatedAt: new Date('2026-08-12T10:00:00Z'),
			}),
			row({
				cycleItemUuid: 'item-1',
				lichessId: 'AAA11',
				updatedAt: new Date('2026-08-11T10:00:00Z'),
			}),
		]);

		const entries = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entries.map((entry) => entry.puzzle.id)).toEqual(['AAA11', 'BBB22']);
		expect(entries[0]?.row.uuid).toBe('attempt-item-1');
	});

	it('numbers every exercise by its place in the pass', async () => {
		const { history } = configure([row({ cycleItemUuid: 'item-2', lichessId: 'BBB22' })]);

		const [entry] = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entry?.position).toBe(2);
		expect(entry?.total).toBe(2);
	});

	it('cuts the history at the pass the run is in', async () => {
		const { history } = configure(
			[
				row({
					cycleItemUuid: 'item-old',
					lichessId: 'AAA11',
					updatedAt: new Date('2026-08-01T10:00:00.000Z'),
				}),
				row({ cycleItemUuid: 'item-1', lichessId: 'BBB22' }),
			],
			{ cycles: [EARLIER_CYCLE, CYCLE], items: [item('item-1', 0)] },
		);

		const entries = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entries.map((entry) => entry.row.uuid)).toEqual(['attempt-item-1']);
	});

	it('numbers a restored exercise from its own row, without the pass order here', async () => {
		const { history } = configure(
			[row({ cycleItemUuid: 'item-9', lichessId: 'BBB22', position: 8 })],
			{ items: [item('item-1', 0)] },
		);

		const [entry] = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entry?.position).toBe(9);
	});

	it('keeps an exercise of the pass whose place is not known here', async () => {
		const { history } = configure([row({ cycleItemUuid: 'item-2', lichessId: 'BBB22' })], {
			items: [item('item-1', 0)],
		});

		const [entry] = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entry?.row.uuid).toBe('attempt-item-2');
		expect(entry?.position).toBeNull();
	});

	it('drops an attempt of another pass played while this one was open', async () => {
		const { history } = configure(
			[
				row({ cycleItemUuid: 'item-1', lichessId: 'AAA11' }),
				row({
					cycleItemUuid: 'crippled-item',
					lichessId: 'BBB22',
					position: 0,
					updatedAt: new Date('2026-08-11T11:00:00.000Z'),
				}),
			],
			{ cycles: [WHOLE_CYCLE] },
		);

		const entries = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entries.map((entry) => entry.row.uuid)).toEqual(['attempt-item-1']);
	});

	it('reads a pass short of the set as one that is not whole, whatever it declares', async () => {
		const { history } = configure(
			[
				row({ cycleItemUuid: 'item-1', lichessId: 'AAA11' }),
				row({
					cycleItemUuid: 'lost-item',
					lichessId: 'BBB22',
					position: 4,
					updatedAt: new Date('2026-08-11T11:00:00.000Z'),
				}),
			],
			{ cycles: [WHOLE_CYCLE], setSize: 5 },
		);

		const entries = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entries.map((entry) => entry.position)).toEqual([1, 5]);
	});

	it('keeps an exercise of the pass however old the attempt is', async () => {
		const { history } = configure(
			[
				row({
					cycleItemUuid: 'item-2',
					lichessId: 'BBB22',
					updatedAt: new Date('2026-08-01T10:00:00.000Z'),
				}),
			],
			{ cycles: [WHOLE_CYCLE] },
		);

		const [entry] = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entry?.position).toBe(2);
	});

	it('falls back to the date only while the pass is not whole here', async () => {
		const { history } = configure(
			[
				row({
					cycleItemUuid: 'downloaded-item',
					lichessId: 'BBB22',
					position: 4,
					updatedAt: new Date('2026-08-11T11:00:00.000Z'),
				}),
			],
			{ cycles: [{ ...CYCLE, expectedItems: 9 }] },
		);

		const [entry] = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entry?.position).toBe(5);
	});

	it('has nothing to show when the pass cannot be told apart', async () => {
		const { history } = configure([row()], { cycles: [] });

		expect(await history.execute({ trainingUuid: TRAINING, kind: 'cycle' })).toEqual([]);
	});

	it('keeps a calibration inside its own round', async () => {
		const { history } = configure(
			[
				row({ kind: 'calibration', lichessId: 'AAA11', roundUuid: 'round-1' }),
				row({ kind: 'calibration', lichessId: 'BBB22', roundUuid: 'round-2' }),
			],
			{ dealt: [dealt('BBB22', 0, 'round-2')] },
		);

		const entries = await history.execute({
			trainingUuid: TRAINING,
			kind: 'calibration',
			roundUuid: 'round-2',
		});

		expect(entries.map((entry) => entry.row.uuid)).toEqual(['attempt-round-2']);
		expect(entries[0]?.position).toBe(1);
	});

	it('drops an attempt whose exercise is no longer cached', async () => {
		const { history, puzzles } = configure([
			row({ cycleItemUuid: 'item-1', lichessId: 'AAA11' }),
			row({ cycleItemUuid: 'item-2', lichessId: 'BBB22' }),
		]);

		puzzles.delete('BBB22');

		const entries = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entries.map((entry) => entry.puzzle.id)).toEqual(['AAA11']);
	});
});
