import { CustomRepository } from '../../shared/util/custom-entity.repository';
import { SYNC_PAGE_ORDER, SyncPage, changedSince } from '../../shared/util/sync-page';

import { Position } from './position.entity';

export class PositionRepository extends CustomRepository<Position> {
	async getManyChangedSince(ownerUuid: string, page: SyncPage): Promise<Position[]> {
		return this.getMany(
			{ $and: [{ owner: ownerUuid }, changedSince<Position>(page)] },
			{ orderBy: SYNC_PAGE_ORDER, limit: page.limit },
		);
	}
}
