import { Injectable } from '@angular/core';
import type { SyncEntity } from '@chesspecker/api-definitions';
import { StoreNames } from 'idb';

import {
	LOCAL_STORE_ENTITY,
	LocalStoreName,
	SETTING_ENTITY,
	SYNC_CURSOR_ENTITY,
	isClearedOnLogout,
	keysOf,
} from '@app/definition/entity-policy.constant';
import { SettingTypeKey } from '@app/definition/model/setting/setting-type.enum';
import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { PendingTable } from '@app/repository/definition/pending-schema.interface';
import { SyncCursorKey } from '@app/repository/definition/sync-cursor-schema.interface';
import {
	GenericRepository,
	RepositoryTransaction,
	TransactionMode,
} from '@app/repository/generic.repository';

/** What is left to push, table by table. */
export type PendingCount = Readonly<Record<SyncEntity, number>>;

export const NO_PENDING: PendingCount = Object.fromEntries(
	SYNC_ENTITIES.map((entity): readonly [SyncEntity, number] => [entity, 0]),
) as PendingCount;

export function sumPending(pending: PendingCount): number {
	return SYNC_ENTITIES.reduce((total, entity) => total + pending[entity], 0);
}

/** What a device would lose if it were emptied now: never pushed, or pushed and refused. */
export interface UnsavedCount {
	readonly pending: number;
	readonly rejected: number;
}

export type UnsavedByEntity = Readonly<Record<SyncEntity, UnsavedCount>>;

export const NO_UNSAVED: UnsavedCount = { pending: 0, rejected: 0 };

export function sumUnsaved(unsaved: UnsavedByEntity): UnsavedCount {
	return SYNC_ENTITIES.reduce(
		(total, entity) => ({
			pending: total.pending + unsaved[entity].pending,
			rejected: total.rejected + unsaved[entity].rejected,
		}),
		NO_UNSAVED,
	);
}

@Injectable({
	providedIn: 'root',
})
export class LocalDataRepository extends GenericRepository<AppSchema> {
	/**
	 * What logging out would delete, table by table: what never reached the server and what
	 * the server refused. A refusal clears `pendingSince`, so counting the pending index
	 * alone reads a device that lost everything as having nothing to lose.
	 */
	async countUnsavedByEntity(): Promise<UnsavedByEntity> {
		return this.transaction(SYNC_STORES, 'readonly', async (transaction) => {
			const counts = await Promise.all(
				SYNC_ENTITIES.map(async (entity): Promise<readonly [SyncEntity, UnsavedCount]> => {
					const table = pendingTable(transaction, entity);
					const [pending, rejected] = await Promise.all([
						table.countBy('pendingSince'),
						table.countBy('rejectedAt'),
					]);

					return [entity, { pending, rejected }];
				}),
			);

			return Object.fromEntries(counts) as UnsavedByEntity;
		});
	}

	async countUnsavedSync(): Promise<UnsavedCount> {
		return sumUnsaved(await this.countUnsavedByEntity());
	}

	/**
	 * What is left to push, table by table: the breakdown the splash shows while pushing.
	 * Eight counts over an index cost the same as their sum.
	 */
	async countPendingByEntity(): Promise<PendingCount> {
		return this.transaction(SYNC_STORES, 'readonly', async (transaction) => {
			const counts = await Promise.all(
				SYNC_ENTITIES.map(async (entity): Promise<readonly [SyncEntity, number]> => [
					entity,
					await pendingTable(transaction, entity).countBy('pendingSince'),
				]),
			);

			return Object.fromEntries(counts) as PendingCount;
		});
	}

	async clearUserData(): Promise<void> {
		await this.transaction(clearedStores, 'readwrite', async (transaction) => {
			await Promise.all([
				...userStores.map((store) => transaction.table(store).clear()),
				transaction.table('setting').deleteMany(userSettings),
				transaction.table('syncCursor').deleteMany(userCursors),
			]);
		});
	}
}

export const SYNC_STORES: StoreNames<AppSchema>[] = [...SYNC_ENTITIES];

export function pendingTable<M extends TransactionMode>(
	transaction: RepositoryTransaction<AppSchema, M>,
	entity: SyncEntity,
): PendingTable<M> {
	return transaction.table(entity) as unknown as PendingTable<M>;
}

const userStores: readonly LocalStoreName[] = keysOf(LOCAL_STORE_ENTITY).filter((store) =>
	isClearedOnLogout(LOCAL_STORE_ENTITY[store]),
);

const userSettings: readonly SettingTypeKey[] = keysOf(SETTING_ENTITY).filter((key) =>
	isClearedOnLogout(SETTING_ENTITY[key]),
);

const userCursors: readonly SyncCursorKey[] = keysOf(SYNC_CURSOR_ENTITY).filter((key) =>
	isClearedOnLogout(SYNC_CURSOR_ENTITY[key]),
);

const clearedStores: StoreNames<AppSchema>[] = [...userStores, 'setting', 'syncCursor'];
