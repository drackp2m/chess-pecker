import { REPLICA_GAME_KINDS } from '@chesspecker/api-definitions';
import type { FilterQuery } from '@mikro-orm/core';

import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { Game } from './game.entity';

export interface GamePage {
	readonly since?: Date | undefined;
	readonly after?: string | undefined;
	readonly limit: number;
}

export class GameRepository extends CustomRepository<Game> {
	async getManyChangedSince(ownerUuid: string, page: GamePage): Promise<Game[]> {
		return this.getMany(
			{ $and: [{ owner: ownerUuid, kind: { $in: [...REPLICA_GAME_KINDS] } }, changedSince(page)] },
			{ orderBy: { receivedAt: 'asc', uuid: 'asc' }, limit: page.limit },
		);
	}

	async getOwnedReplica(ownerUuid: string, uuid: string): Promise<Game> {
		return this.getOne({ uuid, owner: ownerUuid, kind: { $in: [...REPLICA_GAME_KINDS] } });
	}
}

function changedSince({ since, after }: GamePage): FilterQuery<Game> {
	if (undefined === since) {
		return {};
	}

	if (undefined === after) {
		return { receivedAt: { $gte: since } };
	}

	return {
		$or: [{ receivedAt: { $gt: since } }, { receivedAt: since, uuid: { $gt: after } }],
	};
}
