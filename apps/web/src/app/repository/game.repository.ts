import { Injectable } from '@angular/core';
import { gameSyncTransition } from '@chesspecker/api-definitions';
import type { GameSyncVersion } from '@chesspecker/api-definitions';

import { GameRow, GameSchema } from '@app/repository/definition/game-schema.interface';
import { LocalRecord } from '@app/repository/definition/local-record.interface';
import { GenericRepository, RepositoryTable } from '@app/repository/generic.repository';

export type GameSave =
	{ readonly kind: 'saved' } | { readonly kind: 'stale'; readonly game: GameRow };

export type GameTable<M extends 'readonly' | 'readwrite'> = RepositoryTable<GameSchema, 'game', M>;

type LocalChange = 'forward' | 'same' | 'stale';

const SAVED: GameSave = { kind: 'saved' };

@Injectable({
	providedIn: 'root',
})
export class GameRepository extends GenericRepository<GameSchema> {
	async findLatest(): Promise<GameRow | undefined> {
		const games = await this.list('game');

		return games.reduce<GameRow | undefined>(
			(latest, game) =>
				undefined === latest || latest.updatedAt.getTime() < game.updatedAt.getTime()
					? game
					: latest,
			undefined,
		);
	}

	async findByRef(ref: string): Promise<GameRow | undefined> {
		return this.transaction(['game'], 'readonly', (transaction) =>
			findGameByRef(transaction.table('game'), ref),
		);
	}

	async listPending(): Promise<GameRow[]> {
		return this.listBy('game', 'pendingSince');
	}

	async save(game: GameRow): Promise<GameSave> {
		return this.transaction(['game'], 'readwrite', async (transaction) => {
			const table = transaction.table('game');
			const current =
				(await table.find(game.uuid)) ?? (await findGameByRef(table, game.clientRef ?? game.uuid));

			if (undefined === current) {
				await table.upsert({
					...game,
					clientRef: game.clientRef ?? game.uuid,
					pendingSince: game.updatedAt,
				});

				return SAVED;
			}

			const change = localChange(current, game);

			if ('stale' === change) {
				return { kind: 'stale', game: current };
			}

			await table.upsert(merge(current, game, change));

			return SAVED;
		});
	}
}

export function versionOf(game: GameRow): GameSyncVersion {
	return {
		record: game.record,
		moves: game.moves,
		result: game.result,
		termination: game.termination,
	};
}

export function isSameVersion(left: GameRow, right: GameRow): boolean {
	const leftLog = left.record ?? left.moves;
	const rightLog = right.record ?? right.moves;

	return (
		'still' === gameSyncTransition(versionOf(left), versionOf(right)) &&
		leftLog.length === rightLog.length &&
		left.result === right.result &&
		left.termination === right.termination
	);
}

export async function findGameByRef<M extends 'readonly' | 'readwrite'>(
	table: GameTable<M>,
	ref: string,
): Promise<GameRow | undefined> {
	return (await table.find(ref)) ?? table.findBy('clientRef', ref);
}

function localChange(current: GameRow, game: GameRow): LocalChange {
	if ('forward' === gameSyncTransition(versionOf(current), versionOf(game))) {
		return 'forward';
	}

	return isSameVersion(current, game) ? 'same' : 'stale';
}

function merge(current: GameRow, game: GameRow, change: Exclude<LocalChange, 'stale'>): GameRow {
	const isPending = 'forward' === change && undefined === current.rejectedAt;

	return {
		...current,
		...game,
		uuid: current.uuid,
		clientRef: current.clientRef ?? current.uuid,
		createdAt: current.createdAt,
		updatedAt: 'same' === change ? current.updatedAt : game.updatedAt,
		...syncStamps(current),
		...(isPending ? { pendingSince: current.pendingSince ?? game.updatedAt } : {}),
	};
}

function syncStamps(row: LocalRecord): Partial<LocalRecord> {
	return {
		...(undefined === row.syncedAt ? {} : { syncedAt: row.syncedAt }),
		...(undefined === row.pendingSince ? {} : { pendingSince: row.pendingSince }),
		...(undefined === row.rejectedAt ? {} : { rejectedAt: row.rejectedAt }),
		...(undefined === row.rejectedReason ? {} : { rejectedReason: row.rejectedReason }),
	};
}
