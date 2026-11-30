import { EntityManager, Transaction } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { User } from '../../user/user.entity';
import { UserSetting } from '../../user-setting/user-setting.entity';
import { SyncModule } from '../sync.module';
import { resetTrainingFixtures } from '../test/training-tree.fixture';

import { lockUserPushes } from './sync-push-lock.util';

const LOCK_TIMEOUT = '55P03';

const GIVE_UP_WAITING_SOON = `set local lock_timeout = '500ms'`;

async function giveUpWaitingSoon(entityManager: EntityManager): Promise<void> {
	const transaction = entityManager.getTransactionContext<Transaction<object>>();

	await entityManager.getConnection().execute(GIVE_UP_WAITING_SOON, [], 'run', transaction);
}

describe('lockUserPushes', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let user: User;
	let openPush: EntityManager;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, SyncModule] });

		entityManager = module.get(EntityManager);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		user = await resetTrainingFixtures(entityManager);
		openPush = entityManager.fork();

		await openPush.begin();
		await lockUserPushes(openPush, user);
	});

	afterEach(async () => {
		await openPush.rollback();
	});

	it('holds back a second push of the same user while the first is still open', async () => {
		const secondPush = entityManager.fork().transactional(async (em) => {
			await giveUpWaitingSoon(em);
			await lockUserPushes(em, user);
		});

		await expect(secondPush).rejects.toMatchObject({ code: LOCK_TIMEOUT });
	});

	it('lets a setting of the same user through meanwhile, unlike a lock on its row', async () => {
		const setting = entityManager.fork().transactional(async (em) => {
			await giveUpWaitingSoon(em);

			em.persist(new UserSetting({ user, key: 'theme', value: { value: 'dark' } }));
		});

		await expect(setting).resolves.toBeUndefined();
		await expect(entityManager.fork().count(UserSetting, { user })).resolves.toBe(1);
	});
});
