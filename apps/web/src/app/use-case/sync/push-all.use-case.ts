import { Injectable, inject } from '@angular/core';

import { SyncReport } from '@app/definition/sync-progress.type';
import { LocalDataRepository, sumPending } from '@app/repository/local-data.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PushBookmarksUseCase } from '@app/use-case/sync/push-bookmarks.use-case';
import { PushGamesUseCase } from '@app/use-case/sync/push-games.use-case';
import { PushPositionsUseCase } from '@app/use-case/sync/push-positions.use-case';
import { PushSettingsUseCase } from '@app/use-case/sync/push-settings.use-case';
import { PushTrainingsUseCase } from '@app/use-case/sync/push-trainings.use-case';
import { addSettled } from '@app/util/sync/push-settlement';
import { NOTHING_PUSHED, RowPushReport } from '@app/util/sync/row-push';

export type PushAllOutcome = 'cut' | 'done' | 'outdated';

const MAX_LINK_ROUNDS = 8;

/**
 * Everything this device holds and the account does not, uploaded: trainings, games,
 * positions, bookmarks and settings. It runs inside `SYNC_LOCK`, which a pass already holds
 * and logging out takes.
 */
@Injectable({
	providedIn: 'root',
})
export class PushAllUseCase {
	private readonly pushTrainingsUseCase = inject(PushTrainingsUseCase);
	private readonly pushGamesUseCase = inject(PushGamesUseCase);
	private readonly pushPositionsUseCase = inject(PushPositionsUseCase);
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
		const replicas = await this.pushReplicas();
		await this.pushRest();

		const pendingByEntity = await this.localData.countPendingByEntity();

		report({
			uploaded: pushed.confirmed + replicas.confirmed,
			rejected: pushed.rejected + replicas.rejected,
			pendingByEntity,
			pending: sumPending(pendingByEntity),
		});

		if (this.apiSdk.isOutdated()) {
			return 'outdated';
		}

		return pushed.interrupted || replicas.interrupted ? 'cut' : 'done';
	}

	private async pushReplicas(): Promise<RowPushReport> {
		let total = NOTHING_PUSHED;

		for (let round = 0; round < MAX_LINK_ROUNDS; round += 1) {
			const games = await this.pushRows('games', () => this.pushGamesUseCase.execute());
			const positions = await this.pushRows('positions', () => this.pushPositionsUseCase.execute());
			const settled = addSettled(games, positions);

			total = {
				...addSettled(total, settled),
				interrupted: games.interrupted || positions.interrupted,
				waiting: games.waiting + positions.waiting,
			};

			if (total.interrupted || 0 === settled.confirmed || 0 === total.waiting) {
				break;
			}
		}

		return total;
	}

	private async pushRows(
		label: string,
		push: () => Promise<RowPushReport>,
	): Promise<RowPushReport> {
		if (this.apiSdk.isOutdated()) {
			return NOTHING_PUSHED;
		}

		try {
			return await push();
		} catch (error) {
			console.error(`Could not upload the ${label}`, error);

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
