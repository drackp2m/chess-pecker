import { Injectable, inject } from '@angular/core';

import { SyncReport } from '@app/definition/sync-progress.type';
import { LocalDataRepository, sumPending } from '@app/repository/local-data.repository';
import { BookmarkMirrorUseCase } from '@app/use-case/bookmark-mirror.use-case';
import { SettingMirrorUseCase } from '@app/use-case/setting-mirror.use-case';
import { PushTrainingsUseCase } from '@app/use-case/sync/push-trainings.use-case';

/**
 * Everything this device holds and the account does not, uploaded: trainings, bookmarks and
 * settings. It runs inside `SYNC_LOCK`, which a pass already holds and logging out takes.
 */
@Injectable({
	providedIn: 'root',
})
export class PushAllUseCase {
	private readonly pushTrainingsUseCase = inject(PushTrainingsUseCase);
	private readonly bookmarks = inject(BookmarkMirrorUseCase);
	private readonly settings = inject(SettingMirrorUseCase);
	private readonly localData = inject(LocalDataRepository);

	/** `true` when something transient cut the push short and work is left for the next pass. */
	async execute(report: SyncReport): Promise<boolean> {
		report({ phase: 'pushing' });

		const pushed = await this.pushTrainingsUseCase.execute();
		await this.pushBookmarks();
		await this.pushSettings();

		const pendingByEntity = await this.localData.countPendingByEntity();

		report({
			uploaded: pushed.confirmed,
			rejected: pushed.rejected,
			pendingByEntity,
			pending: sumPending(pendingByEntity),
		});

		return pushed.interrupted;
	}

	private async pushBookmarks(): Promise<void> {
		try {
			await this.bookmarks.push();
		} catch (error) {
			console.error('Could not upload the bookmarks', error);
		}
	}

	private async pushSettings(): Promise<void> {
		try {
			await this.settings.pushPending();
		} catch (error) {
			console.error('Could not upload the settings', error);
		}
	}
}
