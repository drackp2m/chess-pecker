import { Injectable } from '@angular/core';
import { StoreNames } from 'idb';

import { AttemptDraft, AttemptIdentity, AttemptProgress } from '@app/definition/attempt-draft.type';
import { AppSchema } from '@app/repository/definition/app-schema.interface';
import { AttemptDraftRow } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import { CalibrationRoundRow } from '@app/repository/definition/training-schema.interface';
import {
	GenericRepository,
	RepositoryTransaction,
	TransactionMode,
} from '@app/repository/generic.repository';
import { currentKey } from '@app/repository/local-key.repository';
import { AttemptDraftMapper } from '@app/util/training/attempt-draft-mapper';

export const ATTEMPT_IDENTITY_STORES: StoreNames<AppSchema>[] = [
	'training',
	'calibrationRound',
	'cycleItem',
];

async function currentIdentity<M extends TransactionMode>(
	transaction: RepositoryTransaction<AppSchema, M>,
	identity: AttemptIdentity,
): Promise<AttemptIdentity> {
	const { roundUuid, cycleItemUuid } = identity;

	return {
		...identity,
		trainingUuid: await currentKey(transaction, 'training', identity.trainingUuid),
		...(undefined === roundUuid
			? {}
			: { roundUuid: await currentKey(transaction, 'calibrationRound', roundUuid) }),
		...(undefined === cycleItemUuid
			? {}
			: { cycleItemUuid: await currentKey(transaction, 'cycleItem', cycleItemUuid) }),
	};
}

export async function currentDraft<M extends TransactionMode>(
	transaction: RepositoryTransaction<AppSchema, M>,
	draft: AttemptDraft,
): Promise<AttemptDraft> {
	return { ...draft, identity: await currentIdentity(transaction, draft.identity) };
}

@Injectable({
	providedIn: 'root',
})
export class PuzzleAttemptRepository extends GenericRepository<AppSchema> {
	async findNearestBefore(lichessId: string, at: Date): Promise<AttemptRow | undefined> {
		const attempts = await this.list('attempt');

		return attempts
			.filter((attempt) => attempt.lichessId === lichessId && attempt.updatedAt <= at)
			.sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime())[0];
	}

	listByUpdatedAt(from: Date, to: Date): Promise<AttemptRow[]> {
		return this.listBy('attempt', 'updatedAt', IDBKeyRange.bound(from, to));
	}

	countByUpdatedAt(from: Date, to: Date): Promise<number> {
		return this.countBy('attempt', 'updatedAt', IDBKeyRange.bound(from, to));
	}

	async listCycleAttempts(trainingUuid: string): Promise<readonly AttemptRow[]> {
		const rows = await this.listBy('attempt', 'trainingUuid', trainingUuid);

		return rows.filter((row) => 'cycle' === row.kind);
	}

	async listRoundAttempts(round: CalibrationRoundRow): Promise<readonly AttemptRow[]> {
		const rows = await this.listBy('attempt', 'trainingUuid', round.trainingUuid);

		return rows.filter((row) => round.uuid === row.roundUuid);
	}

	findDraft(identity: AttemptIdentity): Promise<AttemptDraftRow | undefined> {
		return this.transaction(
			[...ATTEMPT_IDENTITY_STORES, 'attemptDraft'],
			'readonly',
			async (transaction) => {
				const current = await currentIdentity(transaction, identity);

				return transaction.table('attemptDraft').find(AttemptDraftMapper.toSlotId(current));
			},
		);
	}

	/**
	 * The slot the attempt fills, which is what it is recognised by: each side issues its own
	 * uuid, so matching on that would duplicate what is already here.
	 */
	findClosed(identity: AttemptIdentity): Promise<AttemptRow | undefined> {
		return this.transaction(
			[...ATTEMPT_IDENTITY_STORES, 'attempt'],
			'readonly',
			async (transaction) => {
				const current = await currentIdentity(transaction, identity);
				const attempts = transaction.table('attempt');

				if (undefined !== current.cycleItemUuid) {
					return attempts.findBy('cycleItemUuid', current.cycleItemUuid);
				}

				return undefined === current.roundUuid
					? undefined
					: attempts.findBy('roundUuid-puzzleUuid', [current.roundUuid, current.puzzleUuid]);
			},
		);
	}

	async upsertDraft(draft: AttemptDraft, progress: AttemptProgress): Promise<void> {
		await this.transaction(
			[...ATTEMPT_IDENTITY_STORES, 'attemptDraft'],
			'readwrite',
			async (transaction) => {
				const current = await currentDraft(transaction, draft);

				await transaction
					.table('attemptDraft')
					.upsert(AttemptDraftMapper.toDraftRow(current, progress));
			},
		);
	}
}
