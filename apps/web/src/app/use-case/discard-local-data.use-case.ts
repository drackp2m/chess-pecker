import { Injectable, inject } from '@angular/core';

import { ENTITIES, isClearedOnLogout } from '@app/definition/entity-policy.constant';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { RESETTABLE_STORES } from '@app/store/resettable-stores.token';
import { SYNC_LOCK, withExclusiveLock } from '@app/util/exclusive-lock';

@Injectable({
	providedIn: 'root',
})
export class DiscardLocalDataUseCase {
	private readonly localDataRepository = inject(LocalDataRepository);
	private readonly resettableStores = inject(RESETTABLE_STORES);

	async execute(): Promise<void> {
		await withExclusiveLock(SYNC_LOCK, () => this.localDataRepository.clearUserData());

		for (const entity of ENTITIES.filter(isClearedOnLogout)) {
			for (const store of this.resettableStores[entity]) {
				store.reset();
			}
		}
	}
}
