import {
	MigrationOrm,
	SqlValue,
	closeMigrationSchema,
	insertRow,
	openMigrationSchema,
	readSql,
	runSql,
} from '../shared/test/migration-schema';

const SCHEMA = 'migration_training_lists';

const BEFORE = 'Migration20261201021435';

const MIGRATION = 'Migration20261201021502';

const USER = 'user';

const TRAINING = 'training-with-set';

const CALIBRATING = 'training-without-set';

const ABANDONED = 'training-with-an-empty-cycle';

const CLOSED_CYCLE = 'cycle-walked-whole';

const GAPPED_CYCLE = 'cycle-with-gaps';

const EMPTY_CYCLE = 'cycle-without-slots';

const ROUND = 'round';

const BORN = '2026-08-01T09:00:00.000Z';

const FIRST_PLAY = '2026-08-02T10:00:00.000Z';

const LAST_EDIT = '2026-08-02T10:03:00.000Z';

const REPLAY = '2026-08-02T10:05:00.000Z';

interface ListRow {
	list: string[] | null;
}

interface AttemptRow {
	uuid: string;
	cycle: string | null;
	position: number | null;
}

function stamped(row: Record<string, SqlValue>): Record<string, SqlValue> {
	return { created_at: BORN, updated_at: BORN, ...row };
}

describe(`${MIGRATION}, which turns the set and the cycle slots into lists`, () => {
	let orm: MigrationOrm;

	const insert = async (table: string, row: Record<string, SqlValue>): Promise<void> => {
		await insertRow(orm, table, stamped(row));
	};

	const seedPuzzle = async (lichessId: string): Promise<void> => {
		await runSql(
			orm,
			`insert into "puzzle" ("uuid", "lichess_id", "fen", "moves", "rating", "themes", "created_at", "updated_at")
			 values (?, ?, '8/8/8/8/8/8/8/K6k w - - 0 1', '{e2e4}', 1500, '{fork}', ?, ?)`,
			[`puzzle-${lichessId}`, lichessId, BORN, BORN],
		);
	};

	const seedSlot = async (cycle: string, position: number, lichessId: string): Promise<string> => {
		const uuid = `${cycle}-slot-${position.toString()}`;

		await insert('training_cycle_item', {
			uuid,
			cycle_uuid: cycle,
			training_puzzle_uuid: `${TRAINING}-set-${lichessId}`,
			position,
		});

		return uuid;
	};

	const seedCycleAttempt = async (
		uuid: string,
		slot: string,
		lichessId: string,
		createdAt = FIRST_PLAY,
		updatedAt = createdAt,
	): Promise<void> => {
		await insertRow(orm, 'puzzle_attempt', {
			uuid,
			training_uuid: TRAINING,
			kind: 'cycle',
			cycle_item_uuid: slot,
			puzzle_uuid: `puzzle-${lichessId}`,
			duration_ms: 12_000,
			solved: true,
			closure: 'found',
			created_at: createdAt,
			updated_at: updatedAt,
		});
	};

	const seedTrainings = async (): Promise<void> => {
		await insert('user', { uuid: USER, username: 'drackp2m', password: 'password' });

		for (const lichessId of ['aaaaa', 'bbbbb', 'ccccc']) {
			await seedPuzzle(lichessId);
		}

		await insert('training', { uuid: TRAINING, user_uuid: USER, status: 'running' });
		await insert('training', { uuid: CALIBRATING, user_uuid: USER, status: 'calibrating' });
		await insert('training', { uuid: ABANDONED, user_uuid: USER, status: 'cancelled' });

		for (const lichessId of ['ccccc', 'aaaaa', 'bbbbb']) {
			await insert('training_puzzle', {
				uuid: `${TRAINING}-set-${lichessId}`,
				training_uuid: TRAINING,
				puzzle_uuid: `puzzle-${lichessId}`,
			});
		}
	};

	const seedCycles = async (): Promise<void> => {
		const cycle = (
			uuid: string,
			training: string,
			index: number,
			status: string,
		): Record<string, SqlValue> => ({
			uuid,
			training_uuid: training,
			index,
			status,
			item_count: 3,
		});

		await insert('training_cycle', cycle(CLOSED_CYCLE, TRAINING, 1, 'finished'));
		await insert('training_cycle', cycle(GAPPED_CYCLE, TRAINING, 2, 'running'));
		await insert('training_cycle', cycle(EMPTY_CYCLE, ABANDONED, 1, 'cancelled'));

		const replayed = await seedSlot(CLOSED_CYCLE, 0, 'ccccc');

		await seedCycleAttempt('replay', replayed, 'ccccc', REPLAY);
		await seedCycleAttempt('first-play', replayed, 'ccccc');
		const edited = await seedSlot(CLOSED_CYCLE, 1, 'aaaaa');

		await seedCycleAttempt('second', edited, 'aaaaa', FIRST_PLAY, LAST_EDIT);
		await seedCycleAttempt('second-early-version', edited, 'aaaaa');
		await seedCycleAttempt('third', await seedSlot(CLOSED_CYCLE, 2, 'bbbbb'), 'bbbbb');

		await seedSlot(GAPPED_CYCLE, 0, 'bbbbb');
		await seedCycleAttempt('after-a-gap', await seedSlot(GAPPED_CYCLE, 2, 'aaaaa'), 'aaaaa');
		await seedSlot(GAPPED_CYCLE, 5, 'ccccc');
	};

	const seedCalibration = async (): Promise<void> => {
		await insert('training_calibration_round', {
			uuid: ROUND,
			training_uuid: TRAINING,
			index: 1,
			kind: 'exploration',
			rating: 1500,
			outcome: 'accept',
		});
		await insert('puzzle_attempt', {
			uuid: 'calibration',
			training_uuid: TRAINING,
			kind: 'calibration',
			calibration_round_uuid: ROUND,
			puzzle_uuid: 'puzzle-aaaaa',
			duration_ms: 8000,
			solved: false,
			closure: 'revealed',
		});
	};

	const setOf = async (training: string): Promise<string[] | null> => {
		const [row] = await readSql<ListRow>(
			orm,
			'select "set" as "list" from "training" where "uuid" = ?',
			[training],
		);

		return row?.list ?? null;
	};

	const orderOf = async (cycle: string): Promise<string[] | null> => {
		const [row] = await readSql<ListRow>(
			orm,
			'select "order" as "list" from "training_cycle" where "uuid" = ?',
			[cycle],
		);

		return row?.list ?? null;
	};

	const attempts = async (): Promise<AttemptRow[]> =>
		readSql<AttemptRow>(
			orm,
			'select "uuid", "cycle_uuid" as "cycle", "position" from "puzzle_attempt" order by "uuid"',
		);

	beforeAll(async () => {
		orm = await openMigrationSchema(SCHEMA);

		await orm.migrator.up({ to: BEFORE, schema: SCHEMA });
		await seedTrainings();
		await seedCycles();
		await seedCalibration();
		await orm.migrator.up({ to: MIGRATION, schema: SCHEMA });
	});

	afterAll(async () => {
		await closeMigrationSchema(orm, SCHEMA);
	});

	it('turns the set of a training into a list, by exercise', async () => {
		await expect(setOf(TRAINING)).resolves.toStrictEqual(['aaaaa', 'bbbbb', 'ccccc']);
	});

	it('leaves without a set a training that never chose one', async () => {
		await expect(setOf(CALIBRATING)).resolves.toBeNull();
	});

	it('turns the slots of a cycle into its order, by position', async () => {
		await expect(orderOf(CLOSED_CYCLE)).resolves.toStrictEqual(['ccccc', 'aaaaa', 'bbbbb']);
	});

	it('closes the gaps between the positions of a cycle', async () => {
		await expect(orderOf(GAPPED_CYCLE)).resolves.toStrictEqual(['bbbbb', 'aaaaa', 'ccccc']);
	});

	it('gives an empty order to a cycle without slots', async () => {
		await expect(orderOf(EMPTY_CYCLE)).resolves.toStrictEqual([]);
	});

	it('keeps only the first play of a slot played more than once', async () => {
		const uuids = (await attempts()).map((attempt) => attempt.uuid);

		expect(uuids).toContain('first-play');
		expect(uuids).not.toContain('replay');
	});

	it('keeps the last edit of a play uploaded more than once, whenever it arrived', async () => {
		const uuids = (await attempts()).map((attempt) => attempt.uuid);

		expect(uuids).toContain('second');
		expect(uuids).not.toContain('second-early-version');
	});

	it('gives each cycle attempt its cycle and its position in the order', async () => {
		await expect(attempts()).resolves.toStrictEqual([
			{ uuid: 'after-a-gap', cycle: GAPPED_CYCLE, position: 1 },
			{ uuid: 'calibration', cycle: null, position: null },
			{ uuid: 'first-play', cycle: CLOSED_CYCLE, position: 0 },
			{ uuid: 'second', cycle: CLOSED_CYCLE, position: 1 },
			{ uuid: 'third', cycle: CLOSED_CYCLE, position: 2 },
		]);
	});
});
