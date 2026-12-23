import type { LiveGame } from '@chesspecker/api-definitions';
import { Controller, Get, Inject } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { User } from '../user/user.entity';

import { ListLiveGamesUseCase } from './use-case/list-live-games.use-case';

@Controller('live-game')
export class LiveGameController {
	constructor(
		@Inject(ListLiveGamesUseCase)
		private readonly listLiveGamesUseCase: ListLiveGamesUseCase,
	) {}

	@Get()
	async list(@CurrentUser() user: User): Promise<LiveGame[]> {
		return this.listLiveGamesUseCase.execute(user.uuid);
	}
}
