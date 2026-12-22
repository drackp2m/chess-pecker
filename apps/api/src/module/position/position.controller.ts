import type { PositionDetail } from '@chesspecker/api-definitions';
import { Controller, Get, Inject, Param } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { User } from '../user/user.entity';

import { GetPositionUseCase } from './use-case/get-position.use-case';

@Controller('position')
export class PositionController {
	constructor(
		@Inject(GetPositionUseCase)
		private readonly getPositionUseCase: GetPositionUseCase,
	) {}

	@Get(':uuid')
	async getOne(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<PositionDetail> {
		return this.getPositionUseCase.execute(user, uuid);
	}
}
