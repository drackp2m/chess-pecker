import { Injectable, inject } from '@angular/core';
import type { SyncClash } from '@chesspecker/api-definitions';

import { TrainingDiscard } from '@app/definition/sync-discard.type';
import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { SyncClashStore } from '@app/store/sync-clash.store';
import { PullTrainingTreeUseCase } from '@app/use-case/sync/pull-training-tree.use-case';
import { TrainingRestoreUseCase } from '@app/use-case/training-restore.use-case';
import { DISCARD_STORES, dropTree } from '@app/util/sync/discard-pending';

export type AdoptOutcome = 'adopted' | 'partial' | 'unreachable';

interface Adopted {
	readonly discarded: readonly TrainingDiscard[];
	readonly outcome: AdoptOutcome;
}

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

		const adopted =
			undefined === training.syncedAt ? await this.drop(training) : await this.pull(trainingUuid);

		if (undefined === adopted) {
			return 'unreachable';
		}

		for (const discard of adopted.discarded) {
			this.clashes.report(
				undefined !== clash && trainingUuid === discard.trainingUuid
					? { ...discard, clash }
					: discard,
			);
		}

		return adopted.outcome;
	}

	private async drop(training: TrainingRow): Promise<Adopted> {
		await this.repository.transaction(DISCARD_STORES, 'readwrite', (transaction) =>
			dropTree(transaction, training.uuid),
		);

		return {
			discarded: [{ trainingUuid: training.uuid, startedAt: training.createdAt }],
			outcome: 'adopted',
		};
	}

	private async pull(trainingUuid: string): Promise<Adopted | undefined> {
		let discarded: readonly TrainingDiscard[];

		try {
			discarded = (await this.trees.execute(trainingUuid, undefined, 'always')).discarded;
		} catch (error) {
			console.error('Could not bring down the tree another device uploaded first', error);

			return undefined;
		}

		const restored = await this.restore.execute(trainingUuid);

		return { discarded, outcome: 'whole' === restored.state ? 'adopted' : 'partial' };
	}
}
