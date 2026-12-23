import { listOfUserRequestSchema, viaRequestSchema } from '@chesspecker/api-definitions';
import type {
	Lineage,
	ListOfUserRequestParsed,
	ListPage,
	PositionDetail,
	ViaRequestParsed,
} from '@chesspecker/api-definitions';
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { GetLineageUseCase } from '../lineage/use-case/get-lineage.use-case';
import { User } from '../user/user.entity';

import { GetPositionUseCase } from './use-case/get-position.use-case';
import { ListPositionsOfUserUseCase } from './use-case/list-positions-of-user.use-case';

@Controller('position')
export class PositionController {
	constructor(
		@Inject(GetPositionUseCase)
		private readonly getPositionUseCase: GetPositionUseCase,
		@Inject(ListPositionsOfUserUseCase)
		private readonly listPositionsOfUserUseCase: ListPositionsOfUserUseCase,
		@Inject(GetLineageUseCase)
		private readonly getLineageUseCase: GetLineageUseCase,
	) {}

	@Get()
	async listOfUser(
		@CurrentUser() user: User,
		@Query({ schema: listOfUserRequestSchema }) request: ListOfUserRequestParsed,
	): Promise<ListPage<PositionDetail>> {
		return this.listPositionsOfUserUseCase.execute(user, request);
	}

	@Get(':uuid')
	async getOne(
		@CurrentUser() user: User,
		@Param('uuid') uuid: string,
		@Query({ schema: viaRequestSchema }) query: ViaRequestParsed,
	): Promise<PositionDetail> {
		return this.getPositionUseCase.execute(user, uuid, query.via);
	}

	@Get(':uuid/lineage')
	async getLineage(
		@CurrentUser() user: User,
		@Param('uuid') uuid: string,
		@Query({ schema: viaRequestSchema }) query: ViaRequestParsed,
	): Promise<Lineage> {
		return this.getLineageUseCase.execute(user, { entity: 'position', uuid }, query.via);
	}
}
