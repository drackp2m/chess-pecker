import type { SyncCatalogSummary } from '@chesspecker/api-definitions';

import { CatalogCursorState } from '@app/repository/catalog-cursor.repository';

/**
 * With a summary the version decides: re-importing the same CSV leaves the total identical,
 * so counting alone would call the sweep done and freeze the local ratings forever. Without
 * one there is no session, so the decision falls back to the local total, which cannot see a
 * re-import.
 */
export function isCatalogSynced(
	state: CatalogCursorState | undefined,
	summary: SyncCatalogSummary | undefined,
	localTotal?: number,
): boolean {
	if (undefined === state?.completedAt || null === state.completedAt) {
		return false;
	}

	if (undefined === summary) {
		return localTotal === state.total;
	}

	return state.version === summary.version && state.total === summary.total;
}
