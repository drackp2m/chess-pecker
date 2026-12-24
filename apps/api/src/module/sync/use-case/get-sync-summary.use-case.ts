import { REPLICA_GAME_KINDS, SYNC_SCHEMA_VERSION } from '@chesspecker/api-definitions';
import type { SyncEntity, SyncEntitySummary, SyncSummary } from '@chesspecker/api-definitions';
import { EntityManager } from '@mikro-orm/core';
import { Inject, Injectable } from '@nestjs/common';

import { GenerateNowDateUseCase } from '../../../shared/use-case/generate-now-date.use-case';
import { GameRepository } from '../../game/game.repository';
import { PuzzleRepository } from '../../puzzle/puzzle.repository';
import { User } from '../../user/user.entity';

/**
 * The user's tree is cut once and the five branches hang off it: without the `with`, each
 * would repeat the user filter and its parameter five times over.
 */
const ENTITY_SUMMARY = `with owned as (select uuid from training where user_uuid = ?)
 select 'training' as entity, max(t.received_at) as cursor, count(*)::int as count
   from training t join owned o on o.uuid = t.uuid
 union all
 select 'trainingGoal', max(g.received_at), count(*)::int
   from training_goal g join owned o on o.uuid = g.training_uuid
 union all
 select 'calibrationRound', max(r.received_at), count(*)::int
   from training_calibration_round r join owned o on o.uuid = r.training_uuid
 union all
 select 'cycle', max(c.received_at), count(*)::int
   from training_cycle c join owned o on o.uuid = c.training_uuid
 union all
 select 'attempt', max(pa.received_at), count(*)::int
   from puzzle_attempt pa join owned o on o.uuid = pa.training_uuid`;

/**
 * The challenges the caller sent. They never travel upwards — the API owns them — but the
 * device keeps a copy, and this is what tells it whether that copy has fallen behind. An
 * answer moves the challenge's own clock, so a verdict is a change like any other here.
 */
const SHARE_SUMMARY = `select max(updated_at) as cursor, count(*)::int as count
   from puzzle_share where sender_uuid = ?`;

const REPLICA_GAME_KIND_LIST = REPLICA_GAME_KINDS.map((kind) => `'${kind}'`).join(', ');

const GAME_SUMMARY = `select max(received_at) as cursor, count(*)::int as count
   from game where owner_uuid = ? and kind in (${REPLICA_GAME_KIND_LIST})`;

const POSITION_SUMMARY = `select max(received_at) as cursor, count(*)::int as count
   from "position" where owner_uuid = ?`;

interface SummaryRow {
	cursor: Date | string | null;
	count: number;
}

interface EntitySummaryRow extends SummaryRow {
	entity: SyncEntity;
}

/**
 * What is here, in one question: per table, how far the server clock reaches and how many
 * rows there are. The count goes with the stamp because a `MAX` cannot see deletions.
 */
@Injectable()
export class GetSyncSummaryUseCase {
	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(PuzzleRepository)
		private readonly puzzleRepository: PuzzleRepository,
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
	) {}

	async execute(user: User): Promise<SyncSummary> {
		const connection = this.entityManager.fork().getConnection();
		const rows = (await connection.execute<EntitySummaryRow[]>(ENTITY_SUMMARY, [
			user.uuid,
		])) as EntitySummaryRow[];
		const shares = (await connection.execute<SummaryRow[]>(SHARE_SUMMARY, [
			user.uuid,
		])) as SummaryRow[];
		const games = (await connection.execute<SummaryRow[]>(GAME_SUMMARY, [
			user.uuid,
		])) as SummaryRow[];
		const positions = (await connection.execute<SummaryRow[]>(POSITION_SUMMARY, [
			user.uuid,
		])) as SummaryRow[];
		const friendGames = await this.gameRepository.summarizeFinishedWithFriends(user.uuid);

		return {
			serverTime: new GenerateNowDateUseCase().execute().toISOString(),
			schemaVersion: SYNC_SCHEMA_VERSION,
			entities: toEntities(rows),
			catalog: {
				version: (await this.puzzleRepository.lastUpdatedAt())?.toISOString() ?? EMPTY_VERSION,
				total: await this.puzzleRepository.countAll(),
			},
			shares: toSummary(shares[0]),
			games: toSummary(games[0]),
			friendGames: { cursor: toIso(friendGames.receivedAt), count: friendGames.count },
			positions: toSummary(positions[0]),
		};
	}
}

/** An empty catalogue still has a version, so the client compares strings and never nulls. */
const EMPTY_VERSION = new Date(0).toISOString();

const NOTHING: SyncEntitySummary = { cursor: null, count: 0 };

function toEntities(rows: EntitySummaryRow[]): Record<SyncEntity, SyncEntitySummary> {
	const entities: Record<SyncEntity, SyncEntitySummary> = {
		training: NOTHING,
		trainingGoal: NOTHING,
		calibrationRound: NOTHING,
		cycle: NOTHING,
		attempt: NOTHING,
	};

	for (const row of rows) {
		entities[row.entity] = toSummary(row);
	}

	return entities;
}

function toSummary(row: SummaryRow | undefined): SyncEntitySummary {
	return undefined === row ? NOTHING : { cursor: toIso(row.cursor), count: row.count };
}

function toIso(cursor: Date | string | null): string | null {
	return null === cursor ? null : new Date(cursor).toISOString();
}
