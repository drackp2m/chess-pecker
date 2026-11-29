import { TestBed } from '@angular/core/testing';
import type { PuzzleShare, PuzzleShareResultRequest } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { SubmitPuzzleShareAttemptUseCase } from '@app/use-case/submit-puzzle-share-attempt.use-case';

const RESULT: PuzzleShareResultRequest = {
	solved: true,
	closure: 'found',
	hintUsed: false,
	mistakeCount: 0,
	durationMs: 12_000,
};

const SHARE: PuzzleShare = {
	uuid: 'share-1',
	lichessId: 'abcde',
	message: null,
	sender: { user: { uuid: 'uuid-sender', username: 'sender' }, result: null },
	recipients: [{ user: { uuid: 'uuid-friend', username: 'friend' }, result: null }],
	createdAt: '2026-11-29T10:00:00.000Z',
	updatedAt: '2026-11-29T10:05:00.000Z',
};

function configure() {
	const puzzleShare = vi.fn((_route: string, _request: unknown) => Promise.resolve(SHARE));

	TestBed.configureTestingModule({
		providers: [{ provide: ApiSdkService, useValue: { POST: { puzzleShare } } }],
	});

	return { puzzleShare, useCase: TestBed.inject(SubmitPuzzleShareAttemptUseCase) };
}

describe('SubmitPuzzleShareAttemptUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('lets the refusal through when the challenge was already answered', async () => {
		const { puzzleShare, useCase } = configure();
		const refusal = new Error('already answered');

		puzzleShare.mockRejectedValueOnce(refusal);

		await expect(useCase.execute('share-1', RESULT)).rejects.toBe(refusal);
	});

	it('sends the result to that challenge and hands back how it stands now', async () => {
		const { puzzleShare, useCase } = configure();

		await expect(useCase.execute('share-1', RESULT)).resolves.toBe(SHARE);
		expect(puzzleShare).toHaveBeenCalledWith('/:uuid/attempt', {
			path: { uuid: 'share-1' },
			params: RESULT,
		});
	});
});
