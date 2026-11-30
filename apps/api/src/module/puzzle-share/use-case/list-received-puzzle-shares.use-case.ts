import type { PuzzleShare as PuzzleShareResponse } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { User } from '../../user/user.entity';
import { PuzzleShareRecipientRepository } from '../puzzle-share-recipient.repository';

import { PresentPuzzleSharesUseCase } from './present-puzzle-shares.use-case';

const DEFAULT_LIMIT = 50;

/** What reached the caller. The addressing row is the list; the challenge hangs off it. */
@Injectable()
export class ListReceivedPuzzleSharesUseCase {
	constructor(
		@Inject(PuzzleShareRecipientRepository)
		private readonly puzzleShareRecipientRepository: PuzzleShareRecipientRepository,
		@Inject(PresentPuzzleSharesUseCase)
		private readonly presentPuzzleSharesUseCase: PresentPuzzleSharesUseCase,
	) {}

	async execute(user: User): Promise<PuzzleShareResponse[]> {
		const rows = await this.puzzleShareRecipientRepository.getManyByRecipient(
			user.uuid,
			DEFAULT_LIMIT,
		);

		return this.presentPuzzleSharesUseCase.execute(rows.map((row) => row.share));
	}
}
