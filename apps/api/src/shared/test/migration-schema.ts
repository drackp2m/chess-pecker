import type { MikroORM as Orm } from '@mikro-orm/core';
import { type EntityManager, MikroORM, type PostgreSqlDriver } from '@mikro-orm/postgresql';

import { integrationMikroOrmConfig } from './integration-mikro-orm.config';

export type MigrationOrm = Orm<PostgreSqlDriver, EntityManager>;

export type SqlValue = string | number | boolean | null;

interface SchemaRow {
	schema: string | null;
}

export async function openMigrationSchema(schema: string): Promise<MigrationOrm> {
	if ('test' !== process.env['NODE_ENV']) {
		throw new Error(
			`Refusing to rebuild a schema: NODE_ENV is '${process.env['NODE_ENV'] ?? 'undefined'}', not 'test'.`,
		);
	}

	const orm = await MikroORM.init<PostgreSqlDriver, EntityManager>({
		...integrationMikroOrmConfig(),
		driverOptions: { options: `-c search_path=${schema}` },
	});

	await runSql(orm, `drop schema if exists "${schema}" cascade`);
	await runSql(orm, `create schema "${schema}"`);

	const [row] = await readSql<SchemaRow>(orm, 'select current_schema() as schema');

	if (schema !== row?.schema) {
		await orm.close();

		throw new Error(`Refusing to go on: the session is on '${row?.schema ?? 'none'}'.`);
	}

	return orm;
}

export async function closeMigrationSchema(orm: MigrationOrm, schema: string): Promise<void> {
	await runSql(orm, `drop schema if exists "${schema}" cascade`);
	await orm.close();
}

export async function runSql(
	orm: MigrationOrm,
	sql: string,
	params: readonly SqlValue[] = [],
): Promise<void> {
	await orm.em
		.fork()
		.getConnection()
		.execute(sql, [...params]);
}

export async function readSql<T>(
	orm: MigrationOrm,
	sql: string,
	params: readonly SqlValue[] = [],
): Promise<T[]> {
	return await orm.em
		.fork()
		.getConnection()
		.execute<T[]>(sql, [...params]);
}

export async function insertRow(
	orm: MigrationOrm,
	table: string,
	row: Readonly<Record<string, SqlValue>>,
): Promise<void> {
	const columns = Object.keys(row).map((column) => `"${column}"`);
	const values = columns.map(() => '?');

	await runSql(
		orm,
		`insert into "${table}" (${columns.join(', ')}) values (${values.join(', ')})`,
		Object.values(row),
	);
}
