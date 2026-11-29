import { Injectable, inject } from '@angular/core';
import type { SyncCatalogSummary } from '@chesspecker/api-definitions';

import { SyncPhase } from '@app/definition/sync-phase.type';
import { SyncReport } from '@app/definition/sync-progress.type';
import { LocalDataRepository, sumPending } from '@app/repository/local-data.repository';
import { SessionStore } from '@app/store/session.store';
import { BookmarkMirrorUseCase } from '@app/use-case/bookmark-mirror.use-case';
import { PuzzleCatalogReplicaUseCase } from '@app/use-case/puzzle-catalog-replica.use-case';
import { RepairCycleUseCase } from '@app/use-case/repair-cycle.use-case';
import { ShareMirrorUseCase } from '@app/use-case/share-mirror.use-case';
import { GetSyncSummaryUseCase, SyncStatus } from '@app/use-case/sync/get-sync-summary.use-case';
import { OrphanRepairUseCase } from '@app/use-case/sync/orphan-repair.use-case';
import { PullTrainingsUseCase } from '@app/use-case/sync/pull-trainings.use-case';
import { PushAllUseCase } from '@app/use-case/sync/push-all.use-case';
import { SYNC_LOCK, withExclusiveLock } from '@app/util/exclusive-lock';
import { toFailurePhase, toSyncErrorRef } from '@app/util/sync/sync-failure';

interface CatalogSweep {
	readonly summary: SyncCatalogSummary | undefined;
	readonly isTreeComplete: boolean;
}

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
	private readonly catalog = inject(PuzzleCatalogReplicaUseCase);
	private readonly repair = inject(RepairCycleUseCase);
	private readonly orphans = inject(OrphanRepairUseCase);
	private readonly shares = inject(ShareMirrorUseCase);
	private readonly bookmarks = inject(BookmarkMirrorUseCase);
	private readonly localData = inject(LocalDataRepository);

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

		// `GET /sync` belongs to a user, so there is no summary without a session; the catalogue
		// replicates anyway, being global.
		if (!this.session.isAuthenticated()) {
			report({ isReplicaComplete: await this.catalog.isSynced() });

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
		let cut = status.canPush ? await this.pushAllUseCase.execute(report) : false;

		report({ phase: 'pulling' });

		const pulled = await this.puller.execute(status);
		await this.pullBookmarks();

		report({ downloaded: pulled.rows, ...(pulled.interrupted ? {} : { behind: [] }) });

		if ((await this.heal()) && status.canPush) {
			cut = (await this.pushAllUseCase.execute(report)) || cut;
		}

		await this.mirrorShares(status);

		return {
			phase: cut || pulled.interrupted ? 'offline' : 'ready',
			sweep: { summary: status.summary.catalog, isTreeComplete: !pulled.interrupted },
		};
	}

	/**
	 * The challenges this account sent, of which the device only ever keeps a copy: there is
	 * nothing to push, so a trip that fails takes nothing with it and the pass carries on.
	 */
	private async mirrorShares(status: SyncStatus): Promise<void> {
		try {
			await this.shares.pull(status.summary.shares);
		} catch (error) {
			console.error('Could not mirror the challenges this account sent', error);
		}
	}

	private async pullBookmarks(): Promise<void> {
		try {
			await this.bookmarks.pull();
		} catch (error) {
			console.error('Could not mirror the bookmarks', error);
		}
	}

	/**
	 * Nothing to pull is nothing to wait for: boot opens the door on this alone, since the
	 * rest of the pass changes nothing that is about to be painted.
	 */
	private async isReplicaComplete(status: SyncStatus): Promise<boolean> {
		return 0 === status.behind.length && (await this.catalog.isSynced(status.summary.catalog));
	}

	private async heal(): Promise<boolean> {
		const reattached = await this.reattachOrphans();

		try {
			return 0 < (await this.repair.repairAll()).length || reattached;
		} catch (error) {
			console.error('Could not repair the cycles this device holds half of', error);

			return reattached;
		}
	}

	private async reattachOrphans(): Promise<boolean> {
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
		await this.catalog.run(summary, (catalogDone, catalogTotal) => {
			report({ catalogDone, catalogTotal });
		});

		report({ isReplicaComplete: isTreeComplete && (await this.catalog.isSynced(summary)) });
	}

	private async countPending(report: SyncReport): Promise<void> {
		const pendingByEntity = await this.localData.countPendingByEntity();

		report({ pendingByEntity, pending: sumPending(pendingByEntity) });
	}
}
