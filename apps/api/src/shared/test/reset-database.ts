import { type EntityManager, MikroORM, type PostgreSqlDriver } from '@mikro-orm/postgresql';

import { integrationMikroOrmConfig } from './integration-mikro-orm.config';

export default async function setup(): Promise<void> {
	if ('test' !== process.env['NODE_ENV']) {
		throw new Error(
			`Refusing to reset the schema: NODE_ENV is '${process.env['NODE_ENV'] ?? 'undefined'}', not 'test'.`,
		);
	}

	const orm = await MikroORM.init<PostgreSqlDriver, EntityManager>(integrationMikroOrmConfig());
	const connection = orm.em.fork().getConnection();

	await connection.execute('drop schema if exists public cascade');
	await connection.execute('create schema public');
	await orm.migrator.up();
	await orm.close();
}
