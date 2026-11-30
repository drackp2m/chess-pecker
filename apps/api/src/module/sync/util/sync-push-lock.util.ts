import { EntityManager, Transaction } from '@mikro-orm/core';

import { User } from '../../user/user.entity';

export async function lockUserPushes(entityManager: EntityManager, user: User): Promise<void> {
	const transaction = entityManager.getTransactionContext<Transaction<object>>();

	await entityManager.getConnection().execute(USER_PUSH_LOCK, [user.uuid], 'all', transaction);
}

const USER_PUSH_LOCK = `select pg_advisory_xact_lock(hashtext('sync-push'), hashtext(?))`;
