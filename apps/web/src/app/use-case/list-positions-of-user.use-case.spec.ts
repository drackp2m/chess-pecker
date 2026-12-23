import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { positionDetail } from '@app/testing/game.harness';
import { ListPositionsOfUserUseCase } from '@app/use-case/list-positions-of-user.use-case';

function configure() {
	const page = { items: [positionDetail()], hasMore: true };
	const get = vi.fn(() => Promise.resolve(page));

	TestBed.configureTestingModule({
		providers: [{ provide: ApiSdkService, useValue: { GET: { position: get } } }],
	});

	return { page, get, useCase: TestBed.inject(ListPositionsOfUserUseCase) };
}

describe('ListPositionsOfUserUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('asks for the newest positions of the account', async () => {
		const { page, get, useCase } = configure();

		await expect(useCase.execute('ada')).resolves.toBe(page);
		expect(get).toHaveBeenCalledWith('', { query: { username: 'ada' } });
	});

	it('goes on after the last position it was given', async () => {
		const { get, useCase } = configure();
		const last = positionDetail();

		await useCase.execute('ada', last);

		expect(get).toHaveBeenCalledWith('', {
			query: { username: 'ada', before: last.createdAt, beforeUuid: last.uuid },
		});
	});
});
