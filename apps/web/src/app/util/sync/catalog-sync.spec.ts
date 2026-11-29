import type { SyncCatalogSummary } from '@chesspecker/api-definitions';
import { describe, expect, it } from 'vitest';

import { CatalogCursorState } from '@app/repository/catalog-cursor.repository';
import { isCatalogSynced } from '@app/util/sync/catalog-sync';

const SWEPT = new Date('2026-08-18T09:00:00.000Z');

const CURRENT: SyncCatalogSummary = { version: 'v1', total: 2 };

function swept(over: Partial<CatalogCursorState> = {}): CatalogCursorState {
	return {
		cursor: null,
		total: CURRENT.total,
		version: CURRENT.version,
		completedAt: SWEPT,
		...over,
	};
}

describe('isCatalogSynced', () => {
	it('is not synced when no sweep ever ran', () => {
		expect(isCatalogSynced(undefined, CURRENT)).toBe(false);
	});

	it('is not synced while a sweep is halfway through', () => {
		expect(isCatalogSynced(swept({ cursor: 'page-3', completedAt: null }), CURRENT)).toBe(false);
	});

	it('is not synced when the version moved though the total did not', () => {
		expect(isCatalogSynced(swept(), { ...CURRENT, version: 'v2' })).toBe(false);
	});

	it('is not synced without a session when the local total falls short', () => {
		expect(isCatalogSynced(swept(), undefined, 1)).toBe(false);
	});

	it('is synced when version and total match', () => {
		expect(isCatalogSynced(swept(), CURRENT)).toBe(true);
	});

	it('is synced without a session when the local total matches', () => {
		expect(isCatalogSynced(swept(), undefined, CURRENT.total)).toBe(true);
	});
});
