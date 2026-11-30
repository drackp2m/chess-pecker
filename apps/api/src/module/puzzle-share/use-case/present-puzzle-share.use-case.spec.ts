import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { BOB, presented, share, waiting } from '../test/puzzle-share.fixture';

import { PresentPuzzleShareUseCase } from './present-puzzle-share.use-case';
import { PresentPuzzleSharesUseCase } from './present-puzzle-shares.use-case';

describe('PresentPuzzleShareUseCase', () => {
	let useCase: PresentPuzzleShareUseCase;

	const presentPuzzleSharesUseCase = mock<PresentPuzzleSharesUseCase>();

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				PresentPuzzleShareUseCase,
				{ provide: PresentPuzzleSharesUseCase, useValue: presentPuzzleSharesUseCase },
			],
		}).compile();

		useCase = module.get(PresentPuzzleShareUseCase);
	});

	beforeEach(() => {
		mockReset(presentPuzzleSharesUseCase);
	});

	it('falls back to the challenge alone when the batch hands nothing back', async () => {
		presentPuzzleSharesUseCase.execute.mockResolvedValue([]);

		expect(await useCase.execute(share())).toStrictEqual(presented());
	});

	it('answers what the batch presented for the challenge', async () => {
		const challenge = share();
		const full = presented({ recipients: [waiting(BOB)] });

		presentPuzzleSharesUseCase.execute.mockResolvedValue([full]);

		expect(await useCase.execute(challenge)).toBe(full);
		expect(presentPuzzleSharesUseCase.execute).toHaveBeenCalledWith([challenge]);
	});
});
