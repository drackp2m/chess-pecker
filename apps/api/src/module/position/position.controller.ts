import { viaRequestSchema } from '@chesspecker/api-definitions';
import type { Lineage, PositionDetail, ViaRequestParsed } from '@chesspecker/api-definitions';
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { GetLineageUseCase } from '../lineage/use-case/get-lineage.use-case';
import { User } from '../user/user.entity';

import { GetPositionUseCase } from './use-case/get-position.use-case';

@Controller('position')
export class PositionController {
	constructor(
		@Inject(GetPositionUseCase)
		private readonly getPositionUseCase: GetPositionUseCase,
		@Inject(GetLineageUseCase)
		private readonly getLineageUseCase: GetLineageUseCase,
	) {}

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
