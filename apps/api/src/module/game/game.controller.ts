import { viaRequestSchema } from '@chesspecker/api-definitions';
import type { GameDetail, Lineage, ViaRequestParsed } from '@chesspecker/api-definitions';
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { GetLineageUseCase } from '../lineage/use-case/get-lineage.use-case';
import { User } from '../user/user.entity';

import { GetGameUseCase } from './use-case/get-game.use-case';

@Controller('game')
export class GameController {
	constructor(
		@Inject(GetGameUseCase)
		private readonly getGameUseCase: GetGameUseCase,
		@Inject(GetLineageUseCase)
		private readonly getLineageUseCase: GetLineageUseCase,
	) {}

	@Get(':uuid')
	async getOne(
		@CurrentUser() user: User,
		@Param('uuid') uuid: string,
		@Query({ schema: viaRequestSchema }) query: ViaRequestParsed,
	): Promise<GameDetail> {
		return this.getGameUseCase.execute(user, uuid, query.via);
	}

	@Get(':uuid/lineage')
	async getLineage(
		@CurrentUser() user: User,
		@Param('uuid') uuid: string,
		@Query({ schema: viaRequestSchema }) query: ViaRequestParsed,
	): Promise<Lineage> {
		return this.getLineageUseCase.execute(user, { entity: 'game', uuid }, query.via);
	}
}
