import { TestBed } from '@angular/core/testing';
import type { PublicUser } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { UserDirectoryStore } from '@app/store/user-directory.store';
import { GetUserProfileUseCase } from '@app/use-case/get-user-profile.use-case';

const ADA: PublicUser = { uuid: 'uuid-ada', username: 'ada', avatar: null };

function configure(answer: () => Promise<PublicUser>) {
	const get = vi.fn(answer);
	const remember = vi.fn();

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { user: get } } },
			{ provide: UserDirectoryStore, useValue: { remember } },
		],
	});

	return { get, remember, useCase: TestBed.inject(GetUserProfileUseCase) };
}

describe('GetUserProfileUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('lets the failure through and remembers nothing', async () => {
		const { useCase, remember } = configure(() => Promise.reject(new Error('not exists')));

		await expect(useCase.execute('ada')).rejects.toThrow('not exists');
		expect(remember).not.toHaveBeenCalled();
	});

	it('answers with the account and remembers its avatar', async () => {
		const { useCase, get, remember } = configure(() => Promise.resolve(ADA));

		await expect(useCase.execute('ada')).resolves.toBe(ADA);
		expect(get).toHaveBeenCalledWith('/profile/:username', { path: { username: 'ada' } });
		expect(remember).toHaveBeenCalledWith([ADA]);
	});
});
