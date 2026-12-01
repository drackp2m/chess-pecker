import { Injectable, inject } from '@angular/core';
import type { PushTrainingRequest } from '@chesspecker/api-definitions';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { isRejected } from '@app/util/sync/local-record';
import { readLocalTree } from '@app/util/sync/local-tree';
import { SyncManifest, SyncManifestBuilder } from '@app/util/sync/sync-manifest';
import { trainingNode } from '@app/util/sync/tree-nodes';

/** A tree ready to push, with the list its response will have to confirm. */
export interface TrainingTreePush {
	readonly trainingUuid: string;
	readonly request: PushTrainingRequest;
	readonly manifest: SyncManifest;
}

/**
 * A training's tree as it travels: the branches holding something to push, and above them
 * only the parents those need to be named by. A row already up says nothing the server does
 * not know, and sending it made every push re-walk the whole history to learn that.
 */
@Injectable({
	providedIn: 'root',
})
export class BuildTrainingPushUseCase {
	private readonly repository = inject(LocalDataRepository);

	/** `undefined` when the tree has nothing left to push, or was refused whole. */
	async execute(trainingUuid: string): Promise<TrainingTreePush | undefined> {
		const tree = await this.repository.transaction([...SYNC_ENTITIES], 'readonly', (transaction) =>
			readLocalTree(transaction, trainingUuid),
		);

		if (undefined === tree || isRejected(tree.training)) {
			return undefined;
		}

		const manifest = new SyncManifestBuilder();
		const request: PushTrainingRequest = { training: trainingNode(manifest, tree) };

		if (0 === manifest.pending) {
			return undefined;
		}

		return { trainingUuid, request, manifest: manifest.build() };
	}
}
