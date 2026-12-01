import { Injectable, inject } from '@angular/core';
import type { SyncClash } from '@chesspecker/api-definitions';

import { SyncDiscard } from '@app/definition/sync-discard.type';
import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { SyncClashStore } from '@app/store/sync-clash.store';
import { PullTrainingTreeUseCase } from '@app/use-case/sync/pull-training-tree.use-case';
import { TrainingRestoreUseCase } from '@app/use-case/training-restore.use-case';
import { DISCARD_STORES, dropTree } from '@app/util/sync/discard-pending';

export type AdoptOutcome = 'adopted' | 'unreachable';

@Injectable({
	providedIn: 'root',
})
export class AdoptServerTreeUseCase {
	private readonly repository = inject(LocalDataRepository);
	private readonly trees = inject(PullTrainingTreeUseCase);
	private readonly restore = inject(TrainingRestoreUseCase);
	private readonly clashes = inject(SyncClashStore);

	async execute(trainingUuid: string, clash?: SyncClash): Promise<AdoptOutcome> {
		const training = await this.repository.find('training', trainingUuid);

		if (undefined === training) {
			return 'adopted';
		}

		const discarded =
			undefined === training.syncedAt ? await this.drop(training) : await this.pull(trainingUuid);

		if (undefined === discarded) {
			return 'unreachable';
		}

		for (const discard of discarded) {
			this.clashes.report(
				undefined !== clash && trainingUuid === discard.trainingUuid
					? { ...discard, clash }
					: discard,
			);
		}

		return 'adopted';
	}

	private async drop(training: TrainingRow): Promise<readonly SyncDiscard[]> {
		await this.repository.transaction(DISCARD_STORES, 'readwrite', (transaction) =>
			dropTree(transaction, training.uuid),
		);

		return [{ trainingUuid: training.uuid, startedAt: training.createdAt }];
	}

	private async pull(trainingUuid: string): Promise<readonly SyncDiscard[] | undefined> {
		let discarded: readonly SyncDiscard[];

		try {
			discarded = (await this.trees.execute(trainingUuid, undefined, 'always')).discarded;
		} catch (error) {
			console.error('Could not bring down the tree another device uploaded first', error);

			return undefined;
		}

		await this.restore.execute(trainingUuid);

		return discarded;
	}
}
