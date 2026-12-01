import {
	MigrationOrm,
	SqlValue,
	closeMigrationSchema,
	insertRow,
	openMigrationSchema,
	readSql,
	runSql,
} from '../shared/test/migration-schema';

const SCHEMA = 'migration_calibration_lists';

const BEFORE = 'Migration20261201233633';

const MIGRATION = 'Migration20261201233652';

const USER = 'user';

const TRAINING = 'training';

const SCAN = 'scan-round';

const GAPPED_ROUND = 'round-with-gaps';

const EMPTY_ROUND = 'round-without-dealt';

const CYCLE = 'cycle';

const BORN = '2026-08-01T09:00:00.000Z';

const FIRST_PLAY = '2026-08-02T10:00:00.000Z';

const LAST_EDIT = '2026-08-02T10:03:00.000Z';

const REPLAY = '2026-08-02T10:05:00.000Z';

interface ListRow {
	list: string[] | null;
}

interface AttemptRow {
	uuid: string;
	round: string | null;
	cycle: string | null;
	position: number | null;
}

function stamped(row: Record<string, SqlValue>): Record<string, SqlValue> {
	return { created_at: BORN, updated_at: BORN, ...row };
}

describe(`${MIGRATION}, which turns what each calibration round dealt into a list`, () => {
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

	const seedRound = async (uuid: string, index: number, kind: string): Promise<void> => {
		await insert('training_calibration_round', {
			uuid,
			training_uuid: TRAINING,
			index,
			kind,
			rating: 1500,
			outcome: 'raise',
		});
	};

	const seedDealt = async (round: string, position: number, lichessId: string): Promise<void> => {
		await insert('training_calibration_puzzle', {
			uuid: `${round}-dealt-${position.toString()}`,
			calibration_round_uuid: round,
			puzzle_uuid: `puzzle-${lichessId}`,
			position,
		});
	};

	const seedRoundAttempt = async (
		uuid: string,
		round: string,
		lichessId: string,
		createdAt = FIRST_PLAY,
		updatedAt = createdAt,
	): Promise<void> => {
		await insertRow(orm, 'puzzle_attempt', {
			uuid,
			training_uuid: TRAINING,
			kind: 'calibration',
			calibration_round_uuid: round,
			puzzle_uuid: `puzzle-${lichessId}`,
			duration_ms: 8000,
			solved: true,
			closure: 'found',
			created_at: createdAt,
			updated_at: updatedAt,
		});
	};

	const seedTraining = async (): Promise<void> => {
		await insert('user', { uuid: USER, username: 'drackp2m', password: 'password' });

		for (const lichessId of ['aaaaa', 'bbbbb', 'ccccc']) {
			await seedPuzzle(lichessId);
		}

		await insert('training', { uuid: TRAINING, user_uuid: USER, status: 'running' });
	};

	const seedRounds = async (): Promise<void> => {
		await seedRound(SCAN, 1, 'exploration');
		await seedRound(GAPPED_ROUND, 2, 'refine');
		await seedRound(EMPTY_ROUND, 3, 'refine');

		await seedDealt(SCAN, 0, 'ccccc');
		await seedRoundAttempt('replay', SCAN, 'ccccc', REPLAY);
		await seedRoundAttempt('first-play', SCAN, 'ccccc');

		await seedDealt(GAPPED_ROUND, 0, 'bbbbb');
		await seedDealt(GAPPED_ROUND, 2, 'aaaaa');
		await seedDealt(GAPPED_ROUND, 5, 'ccccc');
		await seedRoundAttempt('after-a-gap', GAPPED_ROUND, 'aaaaa', FIRST_PLAY, LAST_EDIT);
		await seedRoundAttempt('after-a-gap-early-version', GAPPED_ROUND, 'aaaaa');
	};

	const seedCycle = async (): Promise<void> => {
		await runSql(
			orm,
			`insert into "training_cycle" ("uuid", "training_uuid", "index", "status", "order", "created_at", "updated_at")
			 values (?, ?, 1, 'running', '{aaaaa}', ?, ?)`,
			[CYCLE, TRAINING, BORN, BORN],
		);
		await insertRow(orm, 'puzzle_attempt', {
			uuid: 'cycle-attempt',
			training_uuid: TRAINING,
			kind: 'cycle',
			cycle_uuid: CYCLE,
			position: 0,
			puzzle_uuid: 'puzzle-aaaaa',
			duration_ms: 12_000,
			solved: true,
			closure: 'found',
			created_at: FIRST_PLAY,
			updated_at: FIRST_PLAY,
		});
	};

	const dealtOf = async (round: string): Promise<string[] | null> => {
		const [row] = await readSql<ListRow>(
			orm,
			'select "dealt" as "list" from "training_calibration_round" where "uuid" = ?',
			[round],
		);

		return row?.list ?? null;
	};

	const attempts = async (): Promise<AttemptRow[]> =>
		readSql<AttemptRow>(
			orm,
			`select "uuid", "calibration_round_uuid" as "round", "cycle_uuid" as "cycle", "position"
			   from "puzzle_attempt" order by "uuid"`,
		);

	beforeAll(async () => {
		orm = await openMigrationSchema(SCHEMA);

		await orm.migrator.up({ to: BEFORE, schema: SCHEMA });
		await seedTraining();
		await seedRounds();
		await seedCycle();
		await orm.migrator.up({ to: MIGRATION, schema: SCHEMA });
	});

	afterAll(async () => {
		await closeMigrationSchema(orm, SCHEMA);
	});

	it('turns what a round dealt into a list, by position', async () => {
		await expect(dealtOf(SCAN)).resolves.toStrictEqual(['ccccc']);
	});

	it('closes the gaps between the positions of a round', async () => {
		await expect(dealtOf(GAPPED_ROUND)).resolves.toStrictEqual(['bbbbb', 'aaaaa', 'ccccc']);
	});

	it('gives an empty list to a round that dealt nothing', async () => {
		await expect(dealtOf(EMPTY_ROUND)).resolves.toStrictEqual([]);
	});

	it('keeps only the first play of an exercise played more than once', async () => {
		const uuids = (await attempts()).map((attempt) => attempt.uuid);

		expect(uuids).toContain('first-play');
		expect(uuids).not.toContain('replay');
	});

	it('keeps the last edit of a play uploaded more than once, whenever it arrived', async () => {
		const uuids = (await attempts()).map((attempt) => attempt.uuid);

		expect(uuids).toContain('after-a-gap');
		expect(uuids).not.toContain('after-a-gap-early-version');
	});

	it('gives each calibration attempt its position in what the round dealt', async () => {
		await expect(attempts()).resolves.toStrictEqual([
			{ uuid: 'after-a-gap', round: GAPPED_ROUND, cycle: null, position: 1 },
			{ uuid: 'cycle-attempt', round: null, cycle: CYCLE, position: 0 },
			{ uuid: 'first-play', round: SCAN, cycle: null, position: 0 },
		]);
	});
});
