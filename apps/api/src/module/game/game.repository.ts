import { REPLICA_GAME_KINDS } from '@chesspecker/api-definitions';

import { CustomRepository } from '../../shared/util/custom-entity.repository';
import { SYNC_PAGE_ORDER, SyncPage, changedSince } from '../../shared/util/sync-page';

import { Game } from './game.entity';

export class GameRepository extends CustomRepository<Game> {
	async getManyChangedSince(ownerUuid: string, page: SyncPage): Promise<Game[]> {
		return this.getMany(
			{
				$and: [
					{ owner: ownerUuid, kind: { $in: [...REPLICA_GAME_KINDS] } },
					changedSince<Game>(page),
				],
			},
			{ orderBy: SYNC_PAGE_ORDER, limit: page.limit },
		);
	}

	async getOwnedReplica(ownerUuid: string, uuid: string): Promise<Game> {
		return this.getOne({ uuid, owner: ownerUuid, kind: { $in: [...REPLICA_GAME_KINDS] } });
	}
}
