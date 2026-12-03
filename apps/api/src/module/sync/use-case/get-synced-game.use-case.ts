import type { SyncGame } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { GameRepository } from '../../game/game.repository';
import { toSyncGame } from '../../game/util/sync-game.util';
import { User } from '../../user/user.entity';

@Injectable()
export class GetSyncedGameUseCase {
	constructor(
		@Inject(GameRepository)
		private readonly gameRepository: GameRepository,
	) {}

	async execute(user: User, uuid: string): Promise<SyncGame> {
		return toSyncGame(await this.gameRepository.getOwnedReplica(user.uuid, uuid));
	}
}
