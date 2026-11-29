import { TestBed } from '@angular/core/testing';
import type { PuzzleShare } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { GetPuzzleShareUseCase } from '@app/use-case/get-puzzle-share.use-case';

const SHARE: PuzzleShare = {
	uuid: 'share-1',
	lichessId: 'abcde',
	message: null,
	sender: { user: { uuid: 'uuid-sender', username: 'sender' }, result: null },
	recipients: [{ user: { uuid: 'uuid-friend', username: 'friend' }, result: null }],
	createdAt: '2026-11-29T10:00:00.000Z',
	updatedAt: '2026-11-29T10:00:00.000Z',
};

function configure() {
	const puzzleShare = vi.fn((_route: string, _request: unknown) => Promise.resolve(SHARE));

	TestBed.configureTestingModule({
		providers: [{ provide: ApiSdkService, useValue: { GET: { puzzleShare } } }],
	});

	return { puzzleShare, useCase: TestBed.inject(GetPuzzleShareUseCase) };
}

describe('GetPuzzleShareUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('lets the failure through when the challenge cannot be fetched', async () => {
		const { puzzleShare, useCase } = configure();
		const failure = new Error('offline');

		puzzleShare.mockRejectedValueOnce(failure);

		await expect(useCase.execute('share-1')).rejects.toBe(failure);
	});

	it('fetches the challenge by its uuid', async () => {
		const { puzzleShare, useCase } = configure();

		await expect(useCase.execute('share-1')).resolves.toBe(SHARE);
		expect(puzzleShare).toHaveBeenCalledWith('/:uuid', { path: { uuid: 'share-1' } });
	});
});
