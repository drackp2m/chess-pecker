import { EntityManager } from '@mikro-orm/core';
import { TestingModule } from '@nestjs/testing';

import { NotFoundException } from '../../shared/exception/not-found.exception';
import { createIntegrationTestingModule } from '../../shared/test/create-integration-testing-module';
import { AppModule } from '../app/app.module';
import { deleteEveryUser } from '../sync/test/training-tree.fixture';

import { Avatar, User } from './user.entity';
import { UserModule } from './user.module';
import { UserRepository } from './user.repository';

describe('UserRepository', () => {
	let module: TestingModule;
	let userRepository: UserRepository;
	let entityManager: EntityManager;

	beforeAll(async () => {
		module = await createIntegrationTestingModule({ imports: [AppModule, UserModule] });

		userRepository = module.get(UserRepository);
		entityManager = module.get(EntityManager);
	});

	afterAll(async () => {
		await module.close();
	});

	beforeEach(async () => {
		await deleteEveryUser(entityManager);
	});

	it('should be defined', () => {
		expect(userRepository).toBeDefined();
	});

	describe('getOne', () => {
		it('throw NotFoundException when user not exists', async () => {
			const searchedUser = userRepository.getOne({ username: 'drackp2m' });

			await expect(searchedUser).rejects.toThrow(NotFoundException);
			await expect(searchedUser).rejects.toMatchObject({ response: { user: 'not exists' } });
		});

		it('should return User instance when exists', async () => {
			await userRepository.insert(
				new User({
					username: 'drackp2m',
					password: 'password',
				}),
			);

			const searchedUser = await userRepository.getOne({ username: 'drackp2m' });

			expect(searchedUser).toBeInstanceOf(User);
			expect(searchedUser.username).toStrictEqual('drackp2m');
		});
	});

	describe('insertOne', () => {
		it('should insert a user in the test database', async () => {
			const insertedUser = await userRepository.insert(
				new User({
					username: 'drackp2m',
					password: 'password',
				}),
			);

			const list = await userRepository.getMany();

			expect(list).toHaveLength(1);
			expect(insertedUser.username).toStrictEqual('drackp2m');
		});
	});

	describe('visibility', () => {
		it('is for friends on a new account, and never leaves the server with it', async () => {
			const { uuid } = await userRepository.insert(
				new User({ username: 'drackp2m', password: 'password' }),
			);

			const user = await userRepository.getOne({ uuid });
			const answer = JSON.stringify(user);

			expect(user.gameVisibility).toBe('friends');
			expect(user.positionVisibility).toBe('friends');
			expect(answer).not.toContain('gameVisibility');
			expect(answer).not.toContain('positionVisibility');
		});
	});

	describe('updateAvatar', () => {
		const stored = async (uuid: string): Promise<Avatar | null | undefined> =>
			(await entityManager.fork().findOneOrFail(User, { uuid })).avatar;

		it('refuses with a not found when the account is gone', async () => {
			const update = userRepository.updateAvatar(
				'missing',
				new Avatar({ piece: 'pawn', color: 'red', background: 'ink' }),
			);

			await expect(update).rejects.toThrow(NotFoundException);
			await expect(update).rejects.toMatchObject({ response: { user: 'not exists' } });
		});

		it('stores the avatar on the account', async () => {
			const user = await userRepository.insert(
				new User({ username: 'drackp2m', password: 'password' }),
			);

			await userRepository.updateAvatar(
				user.uuid,
				new Avatar({ piece: 'knight', color: 'ivory', background: 'ink' }),
			);

			expect(await stored(user.uuid)).toMatchObject({
				piece: 'knight',
				color: 'ivory',
				background: 'ink',
			});
		});

		it('replaces the avatar saved before', async () => {
			const user = await userRepository.insert(
				new User({ username: 'drackp2m', password: 'password' }),
			);

			await userRepository.updateAvatar(
				user.uuid,
				new Avatar({ piece: 'pawn', color: 'red', background: 'ink' }),
			);
			await userRepository.updateAvatar(
				user.uuid,
				new Avatar({ piece: 'king', color: 'blue', background: 'ivory' }),
			);

			expect(await stored(user.uuid)).toMatchObject({
				piece: 'king',
				color: 'blue',
				background: 'ivory',
			});
		});
	});

	describe('updateVisibility', () => {
		it('refuses with a not found when the account is gone', async () => {
			const update = userRepository.updateVisibility('missing', { gameVisibility: 'nobody' });

			await expect(update).rejects.toThrow(NotFoundException);
			await expect(update).rejects.toMatchObject({ response: { user: 'not exists' } });
		});

		it('changes one setting and leaves the other as it was', async () => {
			const { uuid } = await userRepository.insert(
				new User({ username: 'drackp2m', password: 'password' }),
			);

			await userRepository.updateVisibility(uuid, { gameVisibility: 'nobody' });
			await userRepository.updateVisibility(uuid, { positionVisibility: 'everyone' });

			expect(await userRepository.getOne({ uuid })).toMatchObject({
				gameVisibility: 'nobody',
				positionVisibility: 'everyone',
			});
		});
	});
});
