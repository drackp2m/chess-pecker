import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { gameDetail } from '@app/testing/game.harness';
import { ListGameExceptionsUseCase } from '@app/use-case/list-game-exceptions.use-case';

function configure() {
	const page = { items: [gameDetail({ visibility: 'nobody' })], hasMore: true, total: 2 };
	const get = vi.fn(() => Promise.resolve(page));

	TestBed.configureTestingModule({
		providers: [{ provide: ApiSdkService, useValue: { GET: { game: get } } }],
	});

	return { page, get, useCase: TestBed.inject(ListGameExceptionsUseCase) };
}

describe('ListGameExceptionsUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('asks for the newest exceptions', async () => {
		const { page, get, useCase } = configure();

		await expect(useCase.execute()).resolves.toBe(page);
		expect(get).toHaveBeenCalledWith('/exception', { query: {} });
	});

	it('goes on after the last game it was given', async () => {
		const { get, useCase } = configure();
		const last = gameDetail();

		await useCase.execute(last);

		expect(get).toHaveBeenCalledWith('/exception', {
			query: { before: last.createdAt, beforeUuid: last.uuid },
		});
	});
});
