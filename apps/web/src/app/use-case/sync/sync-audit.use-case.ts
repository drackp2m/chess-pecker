import { Injectable, inject } from '@angular/core';
import type { SyncEntity } from '@chesspecker/api-definitions';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { PendingTable } from '@app/repository/definition/pending-schema.interface';
import { SyncCursorRow } from '@app/repository/definition/sync-cursor-schema.interface';
import {
	LocalDataRepository,
	SYNC_STORES,
	pendingTable,
} from '@app/repository/local-data.repository';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { requeued } from '@app/util/sync/local-record';

export interface EntityRejection {
	readonly uuid: string;
	readonly rejectedAt: Date;
	readonly reason: string;
}

export interface EntityAudit {
	readonly rows: number;
	readonly pending: number;
	readonly waitingSince: Date | null;
	readonly rejected: number;
	readonly rejections: readonly EntityRejection[];
}

type SyncAudit = Readonly<Record<SyncEntity, EntityAudit>>;

export interface SyncEntityStatus extends EntityAudit {
	readonly entity: SyncEntity;
	readonly cursor: Date | null;
	readonly remoteCount: number | null;
	readonly syncedAt: Date | null;
	readonly isStale: boolean;
}

export interface SyncAuditReport {
	readonly entities: readonly SyncEntityStatus[];
	readonly pending: number;
	readonly rejected: number;
	readonly rejections: readonly (EntityRejection & { readonly entity: SyncEntity })[];
}

@Injectable({
	providedIn: 'root',
})
export class SyncAuditUseCase {
	private readonly localData = inject(LocalDataRepository);
	private readonly cursors = inject(SyncCursorRepository);

	async read(): Promise<SyncAuditReport> {
		const [audit, stored] = await Promise.all([
			this.audit(SyncPolicy.rejectionSampleSize),
			this.cursors.list('syncCursor'),
		]);
		const rows = new Map(stored.map((row) => [row.key, row]));
		const entities = SYNC_ENTITIES.map((entity) =>
			toStatus(entity, audit[entity], rows.get(entity)),
		);

		return {
			entities,
			pending: entities.reduce((total, entity) => total + entity.pending, 0),
			rejected: entities.reduce((total, entity) => total + entity.rejected, 0),
			rejections: entities.flatMap(({ entity, rejections }) =>
				rejections.map((rejection) => ({ ...rejection, entity })),
			),
		};
	}

	async requeueRejected(): Promise<number> {
		const pendingSince = new Date();

		return this.localData.transaction(SYNC_STORES, 'readwrite', async (transaction) => {
			let count = 0;

			for (const entity of SYNC_ENTITIES) {
				const table = pendingTable(transaction, entity);
				const rejected = await table.listBy('rejectedAt');

				await table.upsertMany(rejected.map((row) => requeued(row, pendingSince)));
				count += rejected.length;
			}

			return count;
		});
	}

	private async audit(sampleSize: number): Promise<SyncAudit> {
		return this.localData.transaction(SYNC_STORES, 'readonly', async (transaction) => {
			const audits = await Promise.all(
				SYNC_ENTITIES.map(async (entity): Promise<readonly [SyncEntity, EntityAudit]> => [
					entity,
					await auditTable(pendingTable(transaction, entity), sampleSize),
				]),
			);

			return Object.fromEntries(audits) as SyncAudit;
		});
	}
}

async function auditTable(
	table: PendingTable<'readonly'>,
	sampleSize: number,
): Promise<EntityAudit> {
	const [rows, pending, waiting, rejected] = await Promise.all([
		table.count(),
		table.countBy('pendingSince'),
		table.listBy('pendingSince', null, 1),
		table.listBy('rejectedAt'),
	]);
	const sample = rejected.slice(0, sampleSize);
	const rejections = sample.flatMap(({ uuid, rejectedAt, rejectedReason }) =>
		undefined === rejectedAt ? [] : [{ uuid, rejectedAt, reason: rejectedReason ?? '' }],
	);

	return {
		rows,
		pending,
		waitingSince: waiting[0]?.pendingSince ?? null,
		rejected: rejected.length,
		rejections,
	};
}

function toStatus(
	entity: SyncEntity,
	audit: EntityAudit,
	cursor: SyncCursorRow | undefined,
): SyncEntityStatus {
	const waiting = audit.waitingSince;

	return {
		...audit,
		entity,
		cursor: undefined === cursor?.cursor || null === cursor.cursor ? null : new Date(cursor.cursor),
		remoteCount: cursor?.count ?? null,
		syncedAt: cursor?.updatedAt ?? null,
		isStale: null !== waiting && SyncPolicy.staleAfterMs < Date.now() - waiting.getTime(),
	};
}
