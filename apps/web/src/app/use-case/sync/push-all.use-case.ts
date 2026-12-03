import { Injectable, inject } from '@angular/core';

import { SyncReport } from '@app/definition/sync-progress.type';
import { LocalDataRepository, sumPending } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PushBookmarksUseCase } from '@app/use-case/sync/push-bookmarks.use-case';
import {
	GamePushReport,
	NOTHING_PUSHED,
	PushGamesUseCase,
} from '@app/use-case/sync/push-games.use-case';
import { PushSettingsUseCase } from '@app/use-case/sync/push-settings.use-case';
import { PushTrainingsUseCase } from '@app/use-case/sync/push-trainings.use-case';

export type PushAllOutcome = 'cut' | 'done' | 'outdated';

/**
 * Everything this device holds and the account does not, uploaded: trainings, games, bookmarks
 * and settings. It runs inside `SYNC_LOCK`, which a pass already holds and logging out takes.
 */
@Injectable({
	providedIn: 'root',
})
export class PushAllUseCase {
	private readonly pushTrainingsUseCase = inject(PushTrainingsUseCase);
	private readonly pushGamesUseCase = inject(PushGamesUseCase);
	private readonly pushBookmarksUseCase = inject(PushBookmarksUseCase);
	private readonly pushSettingsUseCase = inject(PushSettingsUseCase);
	private readonly localData = inject(LocalDataRepository);
	private readonly apiSdk = inject(ApiSdkService);

	async execute(report: SyncReport): Promise<PushAllOutcome> {
		if (this.apiSdk.isOutdated()) {
			return 'outdated';
		}

		report({ phase: 'pushing' });

		const pushed = await this.pushTrainingsUseCase.execute();
		const games = await this.pushGames();
		await this.pushRest();

		const pendingByEntity = await this.localData.countPendingByEntity();

		report({
			uploaded: pushed.confirmed + games.confirmed,
			rejected: pushed.rejected + games.rejected,
			pendingByEntity,
			pending: sumPending(pendingByEntity),
		});

		if (this.apiSdk.isOutdated()) {
			return 'outdated';
		}

		return pushed.interrupted || games.interrupted ? 'cut' : 'done';
	}

	private async pushGames(): Promise<GamePushReport> {
		if (this.apiSdk.isOutdated()) {
			return NOTHING_PUSHED;
		}

		try {
			return await this.pushGamesUseCase.execute();
		} catch (error) {
			console.error('Could not upload the games', error);

			return NOTHING_PUSHED;
		}
	}

	private async pushRest(): Promise<void> {
		if (!this.apiSdk.isOutdated()) {
			await this.pushBookmarks();
		}

		if (!this.apiSdk.isOutdated()) {
			await this.pushSettings();
		}
	}

	private async pushBookmarks(): Promise<void> {
		try {
			await this.pushBookmarksUseCase.execute();
		} catch (error) {
			console.error('Could not upload the bookmarks', error);
		}
	}

	private async pushSettings(): Promise<void> {
		try {
			await this.pushSettingsUseCase.execute();
		} catch (error) {
			console.error('Could not upload the settings', error);
		}
	}
}
