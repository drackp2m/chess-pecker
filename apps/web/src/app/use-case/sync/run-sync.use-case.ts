import { Injectable, inject } from '@angular/core';
import type { SyncCatalogSummary } from '@chesspecker/api-definitions';

import { SyncPhase } from '@app/definition/sync-phase.type';
import { SyncReport } from '@app/definition/sync-progress.type';
import { CatalogCursorRepository } from '@app/repository/catalog-cursor.repository';
import { LocalDataRepository, sumPending } from '@app/repository/local-data.repository';
import { PuzzleRepository } from '@app/repository/puzzle.repository';
import { SessionStore } from '@app/store/session.store';
import { GetSyncSummaryUseCase, SyncStatus } from '@app/use-case/sync/get-sync-summary.use-case';
import { OrphanRepairUseCase } from '@app/use-case/sync/orphan-repair.use-case';
import { PullBookmarksUseCase } from '@app/use-case/sync/pull-bookmarks.use-case';
import { PullFriendGamesUseCase } from '@app/use-case/sync/pull-friend-games.use-case';
import { PullGamesUseCase } from '@app/use-case/sync/pull-games.use-case';
import { PullPositionsUseCase } from '@app/use-case/sync/pull-positions.use-case';
import { PullPuzzleCatalogUseCase } from '@app/use-case/sync/pull-puzzle-catalog.use-case';
import { PullSharesUseCase } from '@app/use-case/sync/pull-shares.use-case';
import { PullTrainingsUseCase, SyncPullReport } from '@app/use-case/sync/pull-trainings.use-case';
import { PushAllUseCase } from '@app/use-case/sync/push-all.use-case';
import { SYNC_LOCK, withExclusiveLock } from '@app/util/exclusive-lock';
import { isCatalogSynced } from '@app/util/sync/catalog-sync';
import { toFailurePhase, toSyncErrorRef } from '@app/util/sync/sync-failure';

interface CatalogSweep {
	readonly summary: SyncCatalogSummary | undefined;
	readonly isTreeComplete: boolean;
}

const SKIPPED_PULL: SyncPullReport = { trainings: 0, rows: 0, interrupted: false };

interface LockedPass {
	readonly phase: SyncPhase;
	readonly sweep?: CatalogSweep;
}

/**
 * The whole pass: `checking` → `pushing` → `pulling`, never the other way round. Pushing
 * first is what gets local rows up before anything from above can overwrite them.
 */
@Injectable({
	providedIn: 'root',
})
export class RunSyncUseCase {
	private readonly session = inject(SessionStore);
	private readonly summaries = inject(GetSyncSummaryUseCase);
	private readonly pushAllUseCase = inject(PushAllUseCase);
	private readonly puller = inject(PullTrainingsUseCase);
	private readonly pullPuzzleCatalogUseCase = inject(PullPuzzleCatalogUseCase);
	private readonly orphans = inject(OrphanRepairUseCase);
	private readonly pullSharesUseCase = inject(PullSharesUseCase);
	private readonly pullBookmarksUseCase = inject(PullBookmarksUseCase);
	private readonly pullGamesUseCase = inject(PullGamesUseCase);
	private readonly pullFriendGamesUseCase = inject(PullFriendGamesUseCase);
	private readonly pullPositionsUseCase = inject(PullPositionsUseCase);
	private readonly localData = inject(LocalDataRepository);
	private readonly catalogCursors = inject(CatalogCursorRepository);
	private readonly puzzles = inject(PuzzleRepository);

	async execute(report: SyncReport): Promise<SyncPhase> {
		try {
			const pass = await withExclusiveLock(SYNC_LOCK, () => this.run(report));

			// The catalogue goes last on purpose: ~22,000 exercises against the tree's dozens, and
			// whoever watches the splash would rather have their own first.
			if (undefined !== pass.sweep) {
				await this.sweepCatalog(pass.sweep, report);
			}

			return pass.phase;
		} catch (error) {
			console.error('The sync pass ended in an error it did not expect', error);
			report({ error: toSyncErrorRef(error) });

			return 'failed';
		}
	}

	private async run(report: SyncReport): Promise<LockedPass> {
		report({ phase: 'checking', error: null });
		await this.heal();
		await this.countPending(report);

		if (this.session.isUnreachable()) {
			return { phase: 'offline' };
		}

		// `GET /sync` belongs to a user, so there is no summary without a session; the catalogue
		// replicates anyway, being global.
		if (!this.session.isAuthenticated()) {
			report({ isReplicaComplete: await this.isCatalogSynced() });

			return { phase: 'ready', sweep: { summary: undefined, isTreeComplete: true } };
		}

		let status: SyncStatus;

		try {
			status = await this.summaries.execute();
		} catch (error) {
			report({ error: toSyncErrorRef(error) });

			return { phase: toFailurePhase(error) };
		}

		report({
			behind: status.behind,
			canPush: status.canPush,
			isReplicaComplete: await this.isReplicaComplete(status),
		});

		return this.transfer(status, report);
	}

	private async transfer(status: SyncStatus, report: SyncReport): Promise<LockedPass> {
		const pushed = status.canPush ? await this.pushAllUseCase.execute(report) : 'outdated';
		const isCurrent = 'outdated' !== pushed;
		let cut = 'cut' === pushed;

		report({ phase: 'pulling' });

		const pulled = isCurrent ? await this.puller.execute(status) : SKIPPED_PULL;

		if (isCurrent) {
			await this.pullGames(status);
			await this.pullPositions(status);
			await this.pullFriendGames(status);
		}

		await this.pullBookmarks();

		report({
			downloaded: pulled.rows,
			...(pulled.interrupted || !isCurrent ? {} : { behind: [] }),
		});

		if ((await this.heal()) && isCurrent) {
			cut = 'cut' === (await this.pushAllUseCase.execute(report)) || cut;
		}

		await this.pullShares(status);

		return {
			phase: cut || pulled.interrupted ? 'offline' : 'ready',
			sweep: {
				summary: status.summary.catalog,
				isTreeComplete: isCurrent && !pulled.interrupted,
			},
		};
	}

	/**
	 * The challenges this account sent, of which the device only ever keeps a copy: there is
	 * nothing to push, so a trip that fails takes nothing with it and the pass carries on.
	 */
	private async pullShares(status: SyncStatus): Promise<void> {
		try {
			await this.pullSharesUseCase.execute(status.summary.shares);
		} catch (error) {
			console.error('Could not pull the challenges this account sent', error);
		}
	}

	private async pullGames(status: SyncStatus): Promise<void> {
		try {
			await this.pullGamesUseCase.execute(status.summary.games);
		} catch (error) {
			console.error('Could not pull the games', error);
		}
	}

	private async pullFriendGames(status: SyncStatus): Promise<void> {
		try {
			await this.pullFriendGamesUseCase.execute(status.summary.friendGames);
		} catch (error) {
			console.error('Could not pull the games played with friends', error);
		}
	}

	private async pullPositions(status: SyncStatus): Promise<void> {
		try {
			await this.pullPositionsUseCase.execute(status.summary.positions);
		} catch (error) {
			console.error('Could not pull the positions', error);
		}
	}

	private async pullBookmarks(): Promise<void> {
		try {
			await this.pullBookmarksUseCase.execute();
		} catch (error) {
			console.error('Could not pull the bookmarks', error);
		}
	}

	/**
	 * Nothing to pull is nothing to wait for: boot opens the door on this alone, since the
	 * rest of the pass changes nothing that is about to be painted.
	 */
	private async isReplicaComplete(status: SyncStatus): Promise<boolean> {
		return 0 === status.behind.length && (await this.isCatalogSynced(status.summary.catalog));
	}

	private async heal(): Promise<boolean> {
		try {
			return 0 < (await this.orphans.execute());
		} catch (error) {
			console.error('Could not reattach the rows that still name a parent by its old uuid', error);

			return false;
		}
	}

	private async sweepCatalog(
		{ summary, isTreeComplete }: CatalogSweep,
		report: SyncReport,
	): Promise<void> {
		await this.pullPuzzleCatalogUseCase.execute(summary, (catalogDone, catalogTotal) => {
			report({ catalogDone, catalogTotal });
		});

		report({ isReplicaComplete: isTreeComplete && (await this.isCatalogSynced(summary)) });
	}

	private async isCatalogSynced(summary?: SyncCatalogSummary): Promise<boolean> {
		const state = await this.catalogCursors.find();
		const localTotal = undefined === summary ? await this.puzzles.countCatalog() : undefined;

		return isCatalogSynced(state, summary, localTotal);
	}

	private async countPending(report: SyncReport): Promise<void> {
		const pendingByEntity = await this.localData.countPendingByEntity();

		report({ pendingByEntity, pending: sumPending(pendingByEntity) });
	}
}
