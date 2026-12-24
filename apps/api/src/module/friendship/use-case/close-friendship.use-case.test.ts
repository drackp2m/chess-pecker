import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { createIntegrationTestingModule } from '../../../shared/test/create-integration-testing-module';
import { AppModule } from '../../app/app.module';
import { UserNotification } from '../../notification/user-notification.entity';
import { resetTrainingFixtures, seedUser } from '../../sync/test/training-tree.fixture';
import { User } from '../../user/user.entity';
import { FriendshipStatus } from '../definition/friendship-status.enum';
import { Friendship } from '../friendship.entity';

import { AnswerFriendRequestUseCase } from './answer-friend-request.use-case';
import { CloseFriendshipUseCase } from './close-friendship.use-case';
import { SendFriendRequestUseCase } from './send-friend-request.use-case';

describe('CloseFriendshipUseCase', () => {
	let module: TestingModule;
	let entityManager: EntityManager;
	let useCase: CloseFriendshipUseCase;
	let sendRequest: SendFriendRequestUseCase;
	let requester: User;
	let addressee: User;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule] });

		entityManager = module.get(EntityManager);
		useCase = module.get(CloseFriendshipUseCase, { strict: false });
		sendRequest = module.get(SendFriendRequestUseCase, { strict: false });
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		requester = await resetTrainingFixtures(entityManager);
		addressee = await seedUser(entityManager, 'rival');
	});

	it('keeps a cancelled request, with its notice already read', async () => {
		const friendship = await sendRequest.execute(requester, { username: 'rival' });

		await useCase.execute(friendship);

		expect((await stored(friendship)).status).toBe(FriendshipStatus.Cancelled);
		await expect(noticesOf(addressee)).resolves.toMatchObject([
			{ type: 'friend-request', readAt: expect.any(Date) as unknown },
		]);
	});

	it('keeps a friendship that is over', async () => {
		const { uuid } = await sendRequest.execute(requester, { username: 'rival' });
		const friendship = await module
			.get(AnswerFriendRequestUseCase, { strict: false })
			.execute(addressee, uuid, FriendshipStatus.Accepted);

		await useCase.execute(friendship);

		expect((await stored(friendship)).status).toBe(FriendshipStatus.Ended);
		await expect(noticesOf(requester)).resolves.toMatchObject([
			{ type: 'friend-request-accepted', readAt: expect.any(Date) as unknown },
		]);
	});

	it('leaves them free to ask again', async () => {
		await useCase.execute(await sendRequest.execute(requester, { username: 'rival' }));

		await expect(
			sendRequest.execute(addressee, { username: requester.username }),
		).resolves.toMatchObject({ status: FriendshipStatus.Pending });
		await expect(entityManager.fork().count(Friendship)).resolves.toBe(2);
	});

	async function stored({ uuid }: Friendship): Promise<Friendship> {
		return entityManager.fork().findOneOrFail(Friendship, { uuid });
	}

	async function noticesOf({ uuid }: User): Promise<UserNotification[]> {
		return entityManager.fork().find(UserNotification, { user: uuid });
	}
});
