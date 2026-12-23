import type { GameVisibility, UpdateGameVisibilityRequest } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { User } from '../../user/user.entity';
import { GameRepository } from '../game.repository';

@Injectable()
export class UpdateGameVisibilityUseCase {
	constructor(
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
	) {}

	async execute(
		user: User,
		uuid: string,
		{ visibility }: UpdateGameVisibilityRequest,
	): Promise<GameVisibility> {
		await this.gameRepository.updateVisibility(user.uuid, uuid, visibility);

		return { visibility };
	}
}
