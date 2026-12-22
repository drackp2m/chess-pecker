import type { LineageEntity } from '@chesspecker/api-definitions';
import { EntityManager, sql } from '@mikro-orm/core';
import type { SqlEntityManager } from '@mikro-orm/postgresql';

import { Game } from '../../game/game.entity';
import { Position } from '../../position/position.entity';
import type { LineageRef } from '../definition/lineage-ref.interface';

const MAX_LINEAGE_LINKS = 100;

export interface LineagePath {
	readonly refs: readonly LineageRef[];
	readonly hasMore: boolean;
}

interface LineageRow {
	readonly game: string | null;
	readonly position: string | null;
}

export async function loadLineagePath(
	entityManager: EntityManager,
	uuid: string,
	limit = MAX_LINEAGE_LINKS,
): Promise<LineagePath> {
	const rows = await loadRows(entityManager as SqlEntityManager, uuid, limit);
	const refs = rows.flatMap((row) => [
		...refTo('game', row.game),
		...refTo('position', row.position),
	]);

	return { refs: refs.slice(0, limit), hasMore: limit < refs.length };
}

async function loadRows(
	entityManager: SqlEntityManager,
	uuid: string,
	limit: number,
): Promise<LineageRow[]> {
	const fromGame = entityManager
		.createQueryBuilder(Game, 'game')
		.select(['game.uuid', 'game.startPosition', sql`1`])
		.where({ uuid });
	const fromPosition = entityManager
		.createQueryBuilder(Position, 'position')
		.select([sql`null`, 'position.uuid', sql`1`])
		.where({ uuid });
	const parents = entityManager
		.createQueryBuilder(Position, 'position')
		.innerJoin('position.sourceGame', 'game')
		.innerJoin(sql.ref('lineage'), 'lineage', { 'lineage.depth': { $lte: limit } })
		.select(['game.uuid', 'game.startPosition', sql`lineage.depth + 1`])
		.where({ uuid: sql.ref('lineage.position') });

	return entityManager
		.createQueryBuilder(Game)
		.withRecursive('lineage', fromGame.unionAll(fromPosition, parents), {
			columns: ['game', 'position', 'depth'],
		})
		.select('*')
		.from('lineage', 'lineage')
		.orderBy({ [sql.ref('lineage.depth')]: 'asc' })
		.execute<LineageRow[]>('all', false);
}

function refTo(entity: LineageEntity, uuid: string | null): LineageRef[] {
	return null === uuid ? [] : [{ entity, uuid }];
}
