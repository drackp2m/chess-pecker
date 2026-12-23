import type { ListPage } from '@chesspecker/api-definitions';
import type { FilterQuery } from '@mikro-orm/core';

import { CustomBaseEntity } from './custom-base.entity';

export interface NewestPage {
	readonly before?: Date | undefined;
	readonly beforeUuid?: string | undefined;
	readonly limit: number;
}

export const NEWEST_FIRST = { createdAt: 'desc', uuid: 'desc' } as const;

export function createdBefore<T extends CustomBaseEntity<T>>({
	before,
	beforeUuid,
}: NewestPage): FilterQuery<T> {
	const where = undefined === before ? {} : beforeCursor(before, beforeUuid);

	return where;
}

export function pageOf<T>(rows: readonly T[], limit: number): ListPage<T> {
	return { items: rows.slice(0, limit), hasMore: limit < rows.length };
}

function beforeCursor(before: Date, beforeUuid: string | undefined): object {
	return undefined === beforeUuid
		? { createdAt: { $lt: before } }
		: { $or: [{ createdAt: { $lt: before } }, { createdAt: before, uuid: { $lt: beforeUuid } }] };
}
