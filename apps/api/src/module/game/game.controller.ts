import type { GameDetail } from '@chesspecker/api-definitions';
import { Controller, Get, Inject, Param } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { User } from '../user/user.entity';

import { GetGameUseCase } from './use-case/get-game.use-case';

@Controller('game')
export class GameController {
	constructor(
		@Inject(GetGameUseCase)
		private readonly getGameUseCase: GetGameUseCase,
	) {}

	@Get(':uuid')
	async getOne(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<GameDetail> {
		return this.getGameUseCase.execute(user, uuid);
	}
}
