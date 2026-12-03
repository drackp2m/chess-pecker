import type { SyncEntitySummary, SyncPageRequest } from '@chesspecker/api-definitions';

import {
	SyncCursorKey,
	SyncCursorRow,
} from '@app/repository/definition/sync-cursor-schema.interface';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';

export interface PagedRow {
	readonly uuid: string;
	readonly receivedAt: string;
}

export interface PagedPull<R extends PagedRow> {
	readonly key: SyncCursorKey;
	readonly cursors: SyncCursorRepository;
	fetch(query: SyncPageRequest): Promise<readonly R[]>;
	merge(rows: readonly R[]): Promise<void>;
}

const PAGE_SIZE = 200;

const MAX_PAGES = 200;

export async function pullPages<R extends PagedRow>(
	pull: PagedPull<R>,
	summary: SyncEntitySummary,
): Promise<void> {
	const stored = await pull.cursors.find('syncCursor', pull.key);

	if (!isBehind(stored, summary)) {
		return;
	}

	if (await walk(pull, stored?.cursor ?? undefined)) {
		await pull.cursors.upsertCursor(pull.key, { cursor: summary.cursor, count: summary.count });
	}
}

async function walk<R extends PagedRow>(
	pull: PagedPull<R>,
	since: string | undefined,
): Promise<boolean> {
	let query: SyncPageRequest = { ...(undefined === since ? {} : { since }), limit: PAGE_SIZE };

	for (let request = 0; request < MAX_PAGES; request += 1) {
		const rows = await pull.fetch(query);

		await pull.merge(rows);

		const last = rows.at(-1);

		if (rows.length < PAGE_SIZE || undefined === last) {
			return true;
		}

		query = { since: last.receivedAt, after: last.uuid, limit: PAGE_SIZE };
		await pull.cursors.upsertCursor(pull.key, { cursor: last.receivedAt });
	}

	return false;
}

function isBehind(local: SyncCursorRow | undefined, remote: SyncEntitySummary): boolean {
	if (null === remote.cursor && 0 === remote.count) {
		return false;
	}

	return (local?.cursor ?? null) !== remote.cursor || (local?.count ?? 0) !== remote.count;
}
