import type { SyncPageRequestParsed, SyncPosition } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { PositionRepository } from '../../position/position.repository';
import { toSyncPosition } from '../../position/util/sync-position.util';
import { User } from '../../user/user.entity';

const DEFAULT_LIMIT = 200;

@Injectable()
export class ListSyncedPositionsUseCase {
	constructor(
		@Inject(PositionRepository)
		private readonly positionRepository: PositionRepository,
	) {}

	async execute(user: User, request: SyncPageRequestParsed): Promise<SyncPosition[]> {
		const positions = await this.positionRepository.getManyChangedSince(user.uuid, {
			since: request.since,
			after: request.after,
			limit: request.limit ?? DEFAULT_LIMIT,
		});

		return positions.map((position) => toSyncPosition(position));
	}
}
