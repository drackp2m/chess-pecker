import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import {
	CalibrationRoundRow,
	TrainingCycleRow,
} from '@app/repository/definition/training-schema.interface';
import { LocalKeyRepository } from '@app/repository/local-key.repository';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { TrainingRepository } from '@app/repository/training.repository';
import { ListTrainingHistoryUseCase } from '@app/use-case/list-training-history.use-case';

const TRAINING = 'training-1';

const CYCLE: TrainingCycleRow = {
	uuid: 'cycle-2',
	trainingUuid: TRAINING,
	index: 2,
	status: 'running',
	order: ['AAA11', 'BBB22'],
	createdAt: new Date('2026-08-11T09:00:00.000Z'),
	updatedAt: new Date('2026-08-11T09:00:00.000Z'),
};

const EARLIER_CYCLE: TrainingCycleRow = {
	uuid: 'cycle-1',
	trainingUuid: TRAINING,
	index: 1,
	status: 'finished',
	order: ['BBB22', 'AAA11'],
	createdAt: new Date('2026-08-01T09:00:00.000Z'),
	updatedAt: new Date('2026-08-01T09:00:00.000Z'),
};

function row(over: Partial<AttemptRow> = {}): AttemptRow {
	const position = over.position ?? 0;
	const slot = over.roundUuid ?? [over.cycleUuid ?? CYCLE.uuid, position.toString()].join('-');

	return {
		uuid: `attempt-${slot}`,
		trainingUuid: TRAINING,
		kind: 'cycle',
		cycleUuid: CYCLE.uuid,
		position,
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

function round(uuid: string, dealt: readonly string[]): CalibrationRoundRow {
	return { uuid, dealt } as CalibrationRoundRow;
}

function configure(
	rows: readonly AttemptRow[],
	options: {
		cycles?: readonly TrainingCycleRow[];
		round?: CalibrationRoundRow;
	} = {},
) {
	const puzzles = new Map(
		rows.map((stored) => [stored.lichessId, puzzleRow(stored.lichessId)] as const),
	);
	const local = {
		find: vi.fn().mockResolvedValue(options.round),
		listCycles: vi.fn().mockResolvedValue(options.cycles ?? [CYCLE]),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: PuzzleAttemptRepository, useValue: { listBy: vi.fn().mockResolvedValue(rows) } },
			{
				provide: PuzzleRepository,
				useValue: {
					find: vi.fn((_store: string, key: string) => Promise.resolve(puzzles.get(key))),
				},
			},
			{ provide: TrainingRepository, useValue: local },
			{
				provide: LocalKeyRepository,
				useValue: { getCurrentKey: (_entity: string, uuid: string) => Promise.resolve(uuid) },
			},
		],
	});

	return { local, puzzles, history: TestBed.inject(ListTrainingHistoryUseCase) };
}

describe('ListTrainingHistoryUseCase', () => {
	beforeEach(() => {
		TestBed.resetTestingModule();
	});

	it('fails with the error of a pass this device could not read', async () => {
		const { local, history } = configure([]);
		const failure = new Error('blocked');

		local.listCycles.mockRejectedValue(failure);

		await expect(history.execute({ trainingUuid: TRAINING, kind: 'cycle' })).rejects.toBe(failure);
	});

	it('has nothing to show when the training has no pass yet', async () => {
		const { history } = configure([row()], { cycles: [] });

		expect(await history.execute({ trainingUuid: TRAINING, kind: 'cycle' })).toEqual([]);
	});

	it('lists what the pass has finished, oldest first', async () => {
		const { history } = configure([
			row({ position: 1, lichessId: 'BBB22', updatedAt: new Date('2026-08-12T10:00:00Z') }),
			row({ position: 0, lichessId: 'AAA11', updatedAt: new Date('2026-08-11T10:00:00Z') }),
		]);

		const entries = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entries.map((entry) => entry.puzzle.id)).toEqual(['AAA11', 'BBB22']);
		expect(entries[0]?.row.uuid).toBe('attempt-cycle-2-0');
	});

	it('numbers every exercise by its place in the order of the pass', async () => {
		const { history } = configure([row({ position: 1, lichessId: 'BBB22' })]);

		const [entry] = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entry?.position).toBe(2);
		expect(entry?.total).toBe(2);
	});

	it('cuts the history at the pass the run is in', async () => {
		const { history } = configure(
			[
				row({ cycleUuid: EARLIER_CYCLE.uuid, position: 0, lichessId: 'BBB22' }),
				row({ position: 1, lichessId: 'BBB22' }),
			],
			{ cycles: [EARLIER_CYCLE, CYCLE] },
		);

		const entries = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entries.map((entry) => entry.row.uuid)).toEqual(['attempt-cycle-2-1']);
	});

	it('shows the last pass once every pass is closed', async () => {
		const { history } = configure(
			[row({ cycleUuid: EARLIER_CYCLE.uuid, position: 1, lichessId: 'AAA11' })],
			{ cycles: [EARLIER_CYCLE] },
		);

		const [entry] = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entry?.position).toBe(2);
	});

	it('keeps an exercise of the pass however old the attempt is', async () => {
		const { history } = configure([
			row({ position: 1, lichessId: 'BBB22', updatedAt: new Date('2026-08-01T10:00:00.000Z') }),
		]);

		const [entry] = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entry?.position).toBe(2);
	});

	it('has nothing to show for a round this device does not hold', async () => {
		const { history } = configure([
			row({ kind: 'calibration', lichessId: 'AAA11', roundUuid: 'round-1' }),
		]);

		const entries = await history.execute({
			trainingUuid: TRAINING,
			kind: 'calibration',
			roundUuid: 'round-1',
		});

		expect(entries).toEqual([]);
	});

	it('keeps a calibration inside its own round', async () => {
		const { history } = configure(
			[
				row({ kind: 'calibration', lichessId: 'AAA11', roundUuid: 'round-1' }),
				row({ kind: 'calibration', lichessId: 'BBB22', roundUuid: 'round-2' }),
			],
			{ round: round('round-2', ['BBB22']) },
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
			row({ position: 0, lichessId: 'AAA11' }),
			row({ position: 1, lichessId: 'BBB22' }),
		]);

		puzzles.delete('BBB22');

		const entries = await history.execute({ trainingUuid: TRAINING, kind: 'cycle' });

		expect(entries.map((entry) => entry.puzzle.id)).toEqual(['AAA11']);
	});
});
