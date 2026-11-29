import { TestBed } from '@angular/core/testing';
import type { CreatePuzzleShareRequest, PuzzleShare } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { CreatePuzzleShareUseCase } from '@app/use-case/create-puzzle-share.use-case';

const REQUEST: CreatePuzzleShareRequest = {
	lichessId: 'abcde',
	recipientUuids: ['uuid-friend'],
	message: '¿A que no?',
};

const SHARE: PuzzleShare = {
	uuid: 'share-1',
	lichessId: 'abcde',
	message: '¿A que no?',
	sender: { user: { uuid: 'uuid-sender', username: 'sender' }, result: null },
	recipients: [{ user: { uuid: 'uuid-friend', username: 'friend' }, result: null }],
	createdAt: '2026-11-29T10:00:00.000Z',
	updatedAt: '2026-11-29T10:00:00.000Z',
};

function configure() {
	const puzzleShare = vi.fn((_route: string, _request: unknown) => Promise.resolve(SHARE));

	TestBed.configureTestingModule({
		providers: [{ provide: ApiSdkService, useValue: { POST: { puzzleShare } } }],
	});

	return { puzzleShare, useCase: TestBed.inject(CreatePuzzleShareUseCase) };
}

describe('CreatePuzzleShareUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('lets the failure through when the challenge cannot be sent', async () => {
		const { puzzleShare, useCase } = configure();
		const failure = new Error('offline');

		puzzleShare.mockRejectedValueOnce(failure);

		await expect(useCase.execute(REQUEST)).rejects.toBe(failure);
	});

	it('sends the challenge as asked and hands back what the server made of it', async () => {
		const { puzzleShare, useCase } = configure();

		await expect(useCase.execute(REQUEST)).resolves.toBe(SHARE);
		expect(puzzleShare).toHaveBeenCalledWith('', { params: REQUEST });
	});
});
