import type { FilterQuery } from '@mikro-orm/core';

import { SyncableBaseEntity } from './syncable-base.entity';

export interface SyncPage {
	readonly since?: Date | undefined;
	readonly after?: string | undefined;
	readonly limit: number;
}

export const SYNC_PAGE_ORDER = { receivedAt: 'asc', uuid: 'asc' } as const;

export function changedSince<T extends SyncableBaseEntity<T>>({
	since,
	after,
}: SyncPage): FilterQuery<T> {
	const where = undefined === since ? {} : afterCursor(since, after);

	return where;
}

function afterCursor(since: Date, after: string | undefined): object {
	return undefined === after
		? { receivedAt: { $gte: since } }
		: { $or: [{ receivedAt: { $gt: since } }, { receivedAt: since, uuid: { $gt: after } }] };
}
