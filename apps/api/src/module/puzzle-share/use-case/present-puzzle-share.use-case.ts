import type { PuzzleShare as PuzzleShareResponse } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { PuzzleShare } from '../puzzle-share.entity';
import { presentShare } from '../util/puzzle-share.util';

import { PresentPuzzleSharesUseCase } from './present-puzzle-shares.use-case';

@Injectable()
export class PresentPuzzleShareUseCase {
	constructor(
		@Inject(PresentPuzzleSharesUseCase)
		private readonly presentPuzzleSharesUseCase: PresentPuzzleSharesUseCase,
	) {}

	async execute(share: PuzzleShare): Promise<PuzzleShareResponse> {
		const [presented] = await this.presentPuzzleSharesUseCase.execute([share]);

		return presented ?? presentShare(share, [], []);
	}
}
