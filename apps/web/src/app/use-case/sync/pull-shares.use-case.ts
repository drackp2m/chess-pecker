import { Injectable, inject } from '@angular/core';
import type { SyncEntitySummary } from '@chesspecker/api-definitions';

import { SyncCursorRow } from '@app/repository/definition/sync-cursor-schema.interface';
import { PuzzleShareRepository } from '@app/repository/puzzle-share.repository';
import { SyncCursorRepository } from '@app/repository/sync-cursor.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PuzzleShareMapper } from '@app/util/puzzle-share-mapper';

/** A page of the feed. Small on purpose: a challenge carries everyone who is in it. */
const PAGE_SIZE = 50;

/** A feed that never advances is a feed that would be walked for ever. */
const MAX_PAGES = 40;

/**
 * The copy of what this account has sent. It only ever comes down: challenges are the one
 * thing whose home is the API and not the device, so there is nothing to push and nothing
 * to lose by logging out. The copy is here so a finished exercise can say it was already
 * shared, and how it went, without a trip.
 */
@Injectable({
	providedIn: 'root',
})
export class PullSharesUseCase {
	private readonly repository = inject(PuzzleShareRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly cursors = inject(SyncCursorRepository);

	/**
	 * Brings down whatever the copy is missing. The summary is what decides: matching stamp
	 * and count means there is nothing to ask for, and the pass costs no trip at all.
	 */
	async execute(summary: SyncEntitySummary): Promise<void> {
		const stored = await this.cursors.find('syncCursor', 'share');

		if (!isBehind(stored, summary)) {
			return;
		}

		await this.walk(stored?.cursor ?? undefined);
		await this.cursors.upsertCursor('share', { cursor: summary.cursor, count: summary.count });
	}

	/**
	 * The feed, page by page, from where the copy stopped. The server answers `>=` the stamp,
	 * so the row the last page ended on comes back once more: writing it again costs nothing
	 * and keeps two challenges sharing a millisecond from falling through the gap.
	 * Uncancellable: the router's navigation would cut a page out of the middle of it.
	 */
	private async walk(since: string | undefined): Promise<void> {
		let cursor = since;

		for (let page = 0; page < MAX_PAGES; page += 1) {
			const shares = await this.apiSdk.GET.puzzleShare('/sent', {
				query: { ...(undefined === cursor ? {} : { since: cursor }), limit: PAGE_SIZE },
				cancellable: false,
			});

			if (0 === shares.length) {
				return;
			}

			await this.repository.upsertMany('share', shares.map(PuzzleShareMapper.toRow));

			const last = shares[shares.length - 1]?.updatedAt;

			// A whole page under one stamp cannot be walked past without reading it twice for
			// ever: the copy takes what it got and waits for the next challenge to move it on.
			if (shares.length < PAGE_SIZE || undefined === last || last === cursor) {
				return;
			}

			cursor = last;
		}
	}
}

/**
 * Matching stamp and count means current, as everywhere else: a `MAX` cannot see a challenge
 * that left, and a count alone cannot see an answer that moved one.
 */
function isBehind(local: SyncCursorRow | undefined, remote: SyncEntitySummary): boolean {
	if (null === remote.cursor && 0 === remote.count) {
		return false;
	}

	return (local?.cursor ?? null) !== remote.cursor || (local?.count ?? 0) !== remote.count;
}
