import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { gameDetail } from '@app/testing/game.harness';
import { ListGamesOfUserUseCase } from '@app/use-case/list-games-of-user.use-case';

function configure() {
	const page = { items: [gameDetail()], hasMore: true };
	const get = vi.fn(() => Promise.resolve(page));

	TestBed.configureTestingModule({
		providers: [{ provide: ApiSdkService, useValue: { GET: { game: get } } }],
	});

	return { page, get, useCase: TestBed.inject(ListGamesOfUserUseCase) };
}

describe('ListGamesOfUserUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('asks for the newest games of the account', async () => {
		const { page, get, useCase } = configure();

		await expect(useCase.execute('ada')).resolves.toBe(page);
		expect(get).toHaveBeenCalledWith('', { query: { username: 'ada' } });
	});

	it('goes on after the last game it was given', async () => {
		const { get, useCase } = configure();
		const last = gameDetail();

		await useCase.execute('ada', last);

		expect(get).toHaveBeenCalledWith('', {
			query: { username: 'ada', before: last.createdAt, beforeUuid: last.uuid },
		});
	});
});
