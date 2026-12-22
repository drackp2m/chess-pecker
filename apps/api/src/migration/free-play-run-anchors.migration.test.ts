import type { PuzzleEvent, PuzzleExploration } from '@chesspecker/api-definitions';

import {
	MigrationOrm,
	SqlValue,
	closeMigrationSchema,
	insertRow,
	openMigrationSchema,
	readSql,
} from '../shared/test/migration-schema';

const SCHEMA = 'migration_free_play_run_anchors';

const BEFORE = 'Migration20261203173425';

const MIGRATION = 'Migration20261221012018_anchor_free_play_runs_by_ply';

const USER = 'user';

const TRAINING = 'training';

const CYCLE = 'cycle';

const PUZZLE = 'puzzle-aaaaa';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const STEPPED_BACK: PuzzleEvent[] = ['e2e4', 'e7e5', 'g1f3', -2];

const BORN = '2026-12-01T09:00:00.000Z';

const PLAYED = '2026-12-02T18:00:00.000Z';

const RECEIVED = '2026-12-02T18:00:05.000Z';

interface SeededAttempt {
	readonly uuid: string;
	readonly record: PuzzleEvent[];
	readonly runs: PuzzleExploration[];
}

interface StoredAttempt {
	runs: PuzzleExploration[];
	updated: Date | string;
	received: Date | string;
}

function run(at: number, events: PuzzleEvent[]): PuzzleExploration {
	return { at, events };
}

const ATTEMPTS: readonly SeededAttempt[] = [
	{ uuid: 'earlier-step', record: ['e2e4', 'e7e5', -2, 'd2d4'], runs: [run(4, ['d7d5'])] },
	{ uuid: 'whole-step', record: STEPPED_BACK, runs: [run(4, ['c7c5'])] },
	{ uuid: 'shorter-step', record: STEPPED_BACK, runs: [run(4, ['b1c3'])] },
	{ uuid: 'misfit', record: STEPPED_BACK, runs: [run(4, ['c7c5']), run(4, ['e2e4'])] },
	{ uuid: 'no-runs', record: STEPPED_BACK, runs: [] },
];

function stamped(row: Record<string, SqlValue>): Record<string, SqlValue> {
	return { created_at: BORN, updated_at: BORN, ...row };
}

describe(`${MIGRATION}, which anchors the free-play runs ply by ply`, () => {
	let orm: MigrationOrm;

	const printed: string[] = [];

	const insert = async (table: string, row: Record<string, SqlValue>): Promise<void> => {
		await insertRow(orm, table, stamped(row));
	};

	const seedTraining = async (): Promise<void> => {
		await insert('user', { uuid: USER, username: 'drackp2m', password: 'password' });
		await insert('puzzle', {
			uuid: PUZZLE,
			lichess_id: 'aaaaa',
			fen: INITIAL,
			moves: '{e2e4,e7e5}',
			rating: 1500,
			themes: '{fork}',
		});
		await insert('training', { uuid: TRAINING, user_uuid: USER, status: 'running' });
		await insert('training_cycle', {
			uuid: CYCLE,
			training_uuid: TRAINING,
			index: 1,
			status: 'running',
			order: '{aaaaa}',
		});
	};

	const seedAttempt = async (attempt: SeededAttempt, position: number): Promise<void> => {
		await insertRow(orm, 'puzzle_attempt', {
			uuid: attempt.uuid,
			training_uuid: TRAINING,
			kind: 'cycle',
			cycle_uuid: CYCLE,
			position,
			puzzle_uuid: PUZZLE,
			duration_ms: 12_000,
			solved: true,
			closure: 'found',
			record: JSON.stringify(attempt.record),
			free_play_runs: JSON.stringify(attempt.runs),
			created_at: PLAYED,
			updated_at: PLAYED,
			received_at: RECEIVED,
		});
	};

	const stored = async (uuid: string): Promise<StoredAttempt | undefined> => {
		const [row] = await readSql<StoredAttempt>(
			orm,
			`select "free_play_runs" as "runs", "updated_at" as "updated", "received_at" as "received"
			   from "puzzle_attempt" where "uuid" = ?`,
			[uuid],
		);

		return row;
	};

	const runsOf = async (uuid: string): Promise<PuzzleExploration[] | undefined> =>
		(await stored(uuid))?.runs;

	beforeAll(async () => {
		vi.spyOn(console, 'log').mockImplementation((message: string) => {
			printed.push(message);
		});

		orm = await openMigrationSchema(SCHEMA);

		await orm.migrator.up({ to: BEFORE, schema: SCHEMA });
		await seedTraining();

		for (const [position, attempt] of ATTEMPTS.entries()) {
			await seedAttempt(attempt, position);
		}

		await orm.migrator.up({ to: MIGRATION, schema: SCHEMA });
	});

	afterAll(async () => {
		vi.restoreAllMocks();
		await closeMigrationSchema(orm, SCHEMA);
	});

	it('counts every ply of a step taken before the run opened', async () => {
		await expect(runsOf('earlier-step')).resolves.toStrictEqual([run(5, ['d7d5'])]);
	});

	it('opens a run after the whole step it hangs from when its moves are legal there', async () => {
		await expect(runsOf('whole-step')).resolves.toStrictEqual([run(5, ['c7c5'])]);
	});

	it('takes one ply less of the step when the whole of it leaves a move illegal', async () => {
		await expect(runsOf('shorter-step')).resolves.toStrictEqual([run(4, ['b1c3'])]);
	});

	it('drops the run that fits no cut of the step and keeps the rest', async () => {
		await expect(runsOf('misfit')).resolves.toStrictEqual([run(5, ['c7c5'])]);
	});

	it('leaves alone an attempt with no free-play runs', async () => {
		await expect(runsOf('no-runs')).resolves.toStrictEqual([]);
	});

	it('keeps when the attempt was updated and when it arrived, so no device pulls it again', async () => {
		const row = await stored('whole-step');

		expect(new Date(row?.updated ?? 0).toISOString()).toBe(PLAYED);
		expect(new Date(row?.received ?? 0).toISOString()).toBe(RECEIVED);
	});

	it('says how many runs it dropped and from which attempts', () => {
		expect(printed).toContain(
			'Re-anchored the free-play runs of 4 attempts, dropped 1 that fit nowhere:\n  misfit: 1',
		);
	});
});
