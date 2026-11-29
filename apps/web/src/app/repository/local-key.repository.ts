import { Injectable, inject } from '@angular/core';
import type { SyncEntity } from '@chesspecker/api-definitions';

import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { RepositoryTransaction, TransactionMode } from '@app/repository/generic.repository';
import { LocalDataRepository, pendingTable } from '@app/repository/local-data.repository';

export async function currentKey<M extends TransactionMode>(
	transaction: RepositoryTransaction<AppSchema, M>,
	entity: SyncEntity,
	uuid: string,
): Promise<string> {
	const table = pendingTable(transaction, entity);

	if (undefined !== (await table.find(uuid))) {
		return uuid;
	}

	return (await table.findBy('clientRef', uuid))?.uuid ?? uuid;
}

@Injectable({
	providedIn: 'root',
})
export class LocalKeyRepository {
	private readonly repository = inject(LocalDataRepository);

	getCurrentKey(entity: SyncEntity, uuid: string): Promise<string> {
		return this.repository.transaction([entity], 'readonly', (transaction) =>
			currentKey(transaction, entity, uuid),
		);
	}
}
