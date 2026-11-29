import { Injectable, inject } from '@angular/core';
import type { PushTrainingResult, SyncEntity, SyncRejection } from '@chesspecker/api-definitions';

import { SYNC_ENTITIES } from '@app/definition/sync-entity.constant';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { RepositoryTransaction } from '@app/repository/generic.repository';
import { LocalDataRepository, pendingTable } from '@app/repository/local-data.repository';
import { TrainingTreePush } from '@app/use-case/sync/build-training-push.use-case';
import {
	NOTHING_SETTLED,
	SETTLE_STORES,
	SyncConfirmCount,
	addSettled,
	refusing,
	sealing,
	settleRow,
} from '@app/util/sync/push-settlement';

type ConfirmTransaction = RepositoryTransaction<AppSchema, 'readwrite'>;

interface Settlement {
	readonly receivedAt: Date;
	readonly uuids: PushTrainingResult['uuids'];
	/** By `entity/local uuid`, the reason the server would not take it. */
	readonly reasons: ReadonlyMap<string, string>;
}

/**
 * What a push response writes back: what landed is sealed, what never will is marked with
 * its reason. It runs after the rekey, so confirmed rows already live under server uuids.
 */
@Injectable({
	providedIn: 'root',
})
export class ConfirmPushUseCase {
	private readonly repository = inject(LocalDataRepository);

	async execute(push: TrainingTreePush, result: PushTrainingResult): Promise<SyncConfirmCount> {
		const settlement: Settlement = {
			receivedAt: new Date(result.receivedAt),
			uuids: result.uuids,
			reasons: toReasons(result.rejected),
		};

		return this.repository.transaction(SETTLE_STORES, 'readwrite', async (transaction) => {
			let settled = NOTHING_SETTLED;

			for (const entity of SYNC_ENTITIES) {
				settled = addSettled(settled, await settleEntity(transaction, entity, push, settlement));
			}

			return settled;
		});
	}
}

async function settleEntity(
	transaction: ConfirmTransaction,
	entity: SyncEntity,
	push: TrainingTreePush,
	settlement: Settlement,
): Promise<SyncConfirmCount> {
	const table = pendingTable(transaction, entity);
	let settled = NOTHING_SETTLED;

	for (const [localUuid, sentAt] of push.manifest[entity]) {
		const reason = settlement.reasons.get(`${entity}/${localUuid}`);

		if (undefined !== reason) {
			const count = await settleRow(
				table,
				localUuid,
				refusing(sentAt, settlement.receivedAt, reason),
			);

			settled = addSettled(settled, { confirmed: 0, rejected: count });

			continue;
		}

		const uuid = settlement.uuids[entity][localUuid] ?? localUuid;
		const count = await settleRow(table, uuid, sealing(sentAt, settlement.receivedAt));

		settled = addSettled(settled, { confirmed: count, rejected: 0 });
	}

	return settled;
}

function toReasons(rejections: readonly SyncRejection[]): Map<string, string> {
	return new Map(
		rejections.map((rejection) => [`${rejection.entity}/${rejection.clientRef}`, rejection.reason]),
	);
}
