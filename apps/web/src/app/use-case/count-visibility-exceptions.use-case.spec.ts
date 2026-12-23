import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { positionRow } from '@app/testing/game.harness';
import { CountVisibilityExceptionsUseCase } from '@app/use-case/count-visibility-exceptions.use-case';
import { ListPositionExceptionsUseCase } from '@app/use-case/list-position-exceptions.use-case';

function configure(count: () => Promise<unknown>) {
	const get = vi.fn(count);

	TestBed.configureTestingModule({
		providers: [
			{ provide: ApiSdkService, useValue: { GET: { game: get } } },
			{
				provide: ListPositionExceptionsUseCase,
				useValue: { execute: () => Promise.resolve([positionRow({ visibility: 'nobody' })]) },
			},
		],
	});

	return { get, useCase: TestBed.inject(CountVisibilityExceptionsUseCase) };
}

describe('CountVisibilityExceptionsUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('still counts the positions when the server does not answer', async () => {
		const { useCase } = configure(() => Promise.reject(new Error('down')));

		await expect(useCase.execute()).resolves.toEqual({ game: null, position: 1 });
	});

	it('counts the games on the server, without bringing them all', async () => {
		const { useCase, get } = configure(() =>
			Promise.resolve({ items: [], hasMore: true, total: 12 }),
		);

		await expect(useCase.execute()).resolves.toEqual({ game: 12, position: 1 });
		expect(get).toHaveBeenCalledWith('/exception', { query: { limit: 1 } });
	});
});
