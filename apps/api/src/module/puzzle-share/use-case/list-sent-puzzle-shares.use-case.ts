import type { PuzzleShare as PuzzleShareResponse } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { User } from '../../user/user.entity';
import { PuzzleShareRepository } from '../puzzle-share.repository';

import { PresentPuzzleSharesUseCase } from './present-puzzle-shares.use-case';

const DEFAULT_LIMIT = 50;

/**
 * The replication feed of what the caller sent: a page whose clock has moved since the
 * stamp given, oldest first. Read whole it is the device's copy; read from a stamp it is
 * only what changed, which is what a mirror asks for on every pass.
 */
@Injectable()
export class ListSentPuzzleSharesUseCase {
	constructor(
		@Inject(PuzzleShareRepository)
		private readonly puzzleShareRepository: PuzzleShareRepository,
		@Inject(PresentPuzzleSharesUseCase)
		private readonly presentPuzzleSharesUseCase: PresentPuzzleSharesUseCase,
	) {}

	async execute(user: User, since?: Date, limit?: number): Promise<PuzzleShareResponse[]> {
		const shares = await this.puzzleShareRepository.getManySentSince(
			user.uuid,
			since,
			limit ?? DEFAULT_LIMIT,
		);

		return this.presentPuzzleSharesUseCase.execute(shares);
	}
}
