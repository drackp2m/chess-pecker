import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { Avatar, User } from '../user.entity';
import { UserRepository } from '../user.repository';

import { SearchUsersUseCase } from './search-users.use-case';

describe('SearchUsersUseCase', () => {
	let useCase: SearchUsersUseCase;

	const userRepository = mock<UserRepository>();
	const currentUser = new User({ uuid: 'me', username: 'drackp2m' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [SearchUsersUseCase, { provide: UserRepository, useValue: userRepository }],
		}).compile();

		useCase = module.get(SearchUsersUseCase);
	});

	beforeEach(() => {
		mockReset(userRepository);
		userRepository.getMany.mockResolvedValue([]);
	});

	it('escapes the LIKE wildcards, so they only match themselves', async () => {
		await useCase.execute(currentUser, { username: 'a%_\\' });

		expect(userRepository.getMany).toHaveBeenCalledWith(
			expect.objectContaining({ username: { $ilike: 'a\\%\\_\\\\%' } }),
			expect.anything(),
		);
	});

	it('searches by prefix, leaving the caller out', async () => {
		await useCase.execute(currentUser, { username: 'ad' });

		expect(userRepository.getMany).toHaveBeenCalledWith(
			{ username: { $ilike: 'ad%' }, uuid: { $ne: 'me' } },
			expect.anything(),
		);
	});

	it('lists by username, ten at most unless told otherwise', async () => {
		await useCase.execute(currentUser, { username: 'ad' });

		expect(userRepository.getMany).toHaveBeenCalledWith(expect.anything(), {
			orderBy: { username: 'asc' },
			limit: 10,
		});
	});

	it('takes the limit it is given', async () => {
		await useCase.execute(currentUser, { username: 'ad', limit: 3 });

		expect(userRepository.getMany).toHaveBeenCalledWith(expect.anything(), {
			orderBy: { username: 'asc' },
			limit: 3,
		});
	});

	it('answers with the public face of each account found', async () => {
		const avatar = { piece: 'pawn', color: 'red', background: 'ink' } as const;

		userRepository.getMany.mockResolvedValue([
			new User({ uuid: 'ada', username: 'ada', password: 'hash', avatar: new Avatar(avatar) }),
			new User({ uuid: 'adam', username: 'adam', password: 'hash' }),
		]);

		expect(await useCase.execute(currentUser, { username: 'ad' })).toStrictEqual([
			{ uuid: 'ada', username: 'ada', avatar },
			{ uuid: 'adam', username: 'adam', avatar: null },
		]);
	});
});
