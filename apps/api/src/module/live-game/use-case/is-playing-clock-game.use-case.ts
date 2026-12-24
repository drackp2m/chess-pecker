import { parseTimeControl } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { ListLiveGamesUseCase } from './list-live-games.use-case';

@Injectable()
export class IsPlayingClockGameUseCase {
	constructor(
		@Inject(ListLiveGamesUseCase)
		private readonly listLiveGamesUseCase: ListLiveGamesUseCase,
	) {}

	async execute(userUuid: string): Promise<boolean> {
		const games = await this.listLiveGamesUseCase.execute(userUuid);

		return games.some(
			({ status, timeControl }) =>
				'playing' === status && 'clock' === parseTimeControl(timeControl)?.kind,
		);
	}
}
