import { TestBed } from '@angular/core/testing';
import type { ProfileVisibility } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';
import { UpdateProfileVisibilityUseCase } from '@app/use-case/update-profile-visibility.use-case';

const SAVED: ProfileVisibility = { gameVisibility: 'nobody', positionVisibility: 'friends' };

function configure(answer: () => Promise<ProfileVisibility>) {
	const patch = vi.fn(answer);
	const adoptVisibility = vi.fn();

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { PATCH: { user: patch } } },
			{ provide: SessionStore, useValue: { adoptVisibility } },
		],
	});

	return { patch, adoptVisibility, useCase: TestBed.inject(UpdateProfileVisibilityUseCase) };
}

describe('UpdateProfileVisibilityUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('lets the failure through and leaves the session as it was', async () => {
		const { useCase, adoptVisibility } = configure(() => Promise.reject(new Error('down')));

		await expect(useCase.execute({ gameVisibility: 'nobody' })).rejects.toThrow('down');
		expect(adoptVisibility).not.toHaveBeenCalled();
	});

	it('sends only what changed and keeps what the server answers in the session', async () => {
		const { useCase, patch, adoptVisibility } = configure(() => Promise.resolve(SAVED));

		await expect(useCase.execute({ gameVisibility: 'nobody' })).resolves.toBe(SAVED);
		expect(patch).toHaveBeenCalledWith('/visibility', { params: { gameVisibility: 'nobody' } });
		expect(adoptVisibility).toHaveBeenCalledWith(SAVED);
	});
});
