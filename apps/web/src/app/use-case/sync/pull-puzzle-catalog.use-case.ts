import { Injectable, inject } from '@angular/core';
import type { SyncCatalogSummary } from '@chesspecker/api-definitions';

import {
	CatalogCursorRepository,
	CatalogCursorState,
} from '@app/repository/catalog-cursor.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { CachePuzzlesUseCase } from '@app/use-case/cache-puzzles.use-case';
import { CATALOG_LOCK, withExclusiveLock } from '@app/util/exclusive-lock';
import { isCatalogSynced } from '@app/util/sync/catalog-sync';

const PAGE_SIZE = 500;

/** How many exercises the replica holds and how many there are: what the splash counts. */
export type CatalogProgress = (done: number, total: number) => void;

/**
 * The catalogue replicated here. It belongs to nobody — no `pendingSince`, no conflicts, no
 * "local wins" — so it is a paged sweep the pass fires rather than another of its tables.
 */
@Injectable({
	providedIn: 'root',
})
export class PullPuzzleCatalogUseCase {
	private readonly apiSdk = inject(ApiSdkService);
	private readonly cursors = inject(CatalogCursorRepository);
	private readonly puzzles = inject(PuzzleRepository);
	private readonly cachePuzzlesUseCase = inject(CachePuzzlesUseCase);

	private sweeping: Promise<void> | null = null;

	/**
	 * `summary` is what the server says it holds. Without a session there is none, so the
	 * decision falls back to the local total, which cannot see a re-import.
	 */
	async execute(summary?: SyncCatalogSummary, progress?: CatalogProgress): Promise<void> {
		this.sweeping ??= withExclusiveLock(CATALOG_LOCK, () => this.sweep(summary, progress))
			.catch(() => undefined)
			.finally(() => {
				this.sweeping = null;
			});

		return this.sweeping;
	}

	private async sweep(
		summary: SyncCatalogSummary | undefined,
		progress: CatalogProgress | undefined,
	): Promise<void> {
		const state = await this.cursors.find();
		let done = await this.puzzles.countCatalog();

		if (isCatalogSynced(state, summary, done)) {
			return;
		}

		let cursor = this.resumeFrom(state);
		let pending = true;

		progress?.(done, summary?.total ?? state?.total ?? 0);

		while (pending) {
			const page = await this.apiSdk.GET.puzzle('/catalog', {
				query: null === cursor ? { limit: PAGE_SIZE } : { limit: PAGE_SIZE, after: cursor },
				cancellable: false,
			});

			await this.cachePuzzlesUseCase.execute(page.items);

			const next = page.nextCursor === cursor ? null : page.nextCursor;

			done += page.items.length;
			progress?.(done, summary?.total ?? page.total);

			await this.saveCursor(next, page.total, summary?.version ?? state?.version ?? null);

			cursor = next;
			pending = null !== next;
		}
	}

	/**
	 * The version is the one from before the sweep began: keeping the old one is what lets the
	 * next pass notice a catalogue that changed halfway through.
	 */
	private async saveCursor(
		cursor: string | null,
		total: number,
		version: string | null,
	): Promise<void> {
		await this.cursors.upsert({
			cursor,
			total,
			version,
			completedAt: null === cursor ? new Date() : null,
		});
	}

	private resumeFrom(state: CatalogCursorState | undefined): string | null {
		return null !== state?.completedAt ? null : state.cursor;
	}
}
