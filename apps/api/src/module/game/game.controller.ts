import {
	listOfUserRequestSchema,
	newestPageRequestSchema,
	updateGameVisibilityRequestSchema,
	viaRequestSchema,
} from '@chesspecker/api-definitions';
import type {
	CountedPage,
	GameDetail,
	GameVisibility,
	Lineage,
	ListOfUserRequestParsed,
	ListPage,
	NewestPageRequestParsed,
	UpdateGameVisibilityRequest,
	ViaRequestParsed,
} from '@chesspecker/api-definitions';
import { Body, Controller, Get, Inject, Param, Patch, Query } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { GetLineageUseCase } from '../lineage/use-case/get-lineage.use-case';
import { User } from '../user/user.entity';

import { GetGameUseCase } from './use-case/get-game.use-case';
import { ListGameExceptionsUseCase } from './use-case/list-game-exceptions.use-case';
import { ListGamesOfUserUseCase } from './use-case/list-games-of-user.use-case';
import { UpdateGameVisibilityUseCase } from './use-case/update-game-visibility.use-case';

@Controller('game')
export class GameController {
	constructor(
		@Inject(GetGameUseCase)
		private readonly getGameUseCase: GetGameUseCase,
		@Inject(ListGamesOfUserUseCase)
		private readonly listGamesOfUserUseCase: ListGamesOfUserUseCase,
		@Inject(ListGameExceptionsUseCase)
		private readonly listGameExceptionsUseCase: ListGameExceptionsUseCase,
		@Inject(UpdateGameVisibilityUseCase)
		private readonly updateGameVisibilityUseCase: UpdateGameVisibilityUseCase,
		@Inject(GetLineageUseCase)
		private readonly getLineageUseCase: GetLineageUseCase,
	) {}

	@Get()
	async listOfUser(
		@CurrentUser() user: User,
		@Query({ schema: listOfUserRequestSchema }) request: ListOfUserRequestParsed,
	): Promise<ListPage<GameDetail>> {
		return this.listGamesOfUserUseCase.execute(user, request);
	}

	@Get('exception')
	async listExceptions(
		@CurrentUser() user: User,
		@Query({ schema: newestPageRequestSchema }) request: NewestPageRequestParsed,
	): Promise<CountedPage<GameDetail>> {
		return this.listGameExceptionsUseCase.execute(user, request);
	}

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

	@Patch(':uuid/visibility')
	async updateVisibility(
		@CurrentUser() user: User,
		@Param('uuid') uuid: string,
		@Body({ schema: updateGameVisibilityRequestSchema }) request: UpdateGameVisibilityRequest,
	): Promise<GameVisibility> {
		return this.updateGameVisibilityUseCase.execute(user, uuid, request);
	}
}
