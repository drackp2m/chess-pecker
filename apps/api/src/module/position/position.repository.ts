import type { Visibility } from '@chesspecker/api-definitions';
import type { FilterQuery } from '@mikro-orm/core';

import { CustomRepository } from '../../shared/util/custom-entity.repository';
import { NEWEST_FIRST, NewestPage, createdBefore } from '../../shared/util/newest-page';
import { SYNC_PAGE_ORDER, SyncPage, changedSince } from '../../shared/util/sync-page';
import type { User } from '../user/user.entity';

import { Position } from './position.entity';

export class PositionRepository extends CustomRepository<Position> {
	async getManyChangedSince(ownerUuid: string, page: SyncPage): Promise<Position[]> {
		return this.getMany(
			{ $and: [{ owner: ownerUuid }, changedSince<Position>(page)] },
			{ orderBy: SYNC_PAGE_ORDER, limit: page.limit },
		);
	}

	async getManyShownBy(
		user: User,
		levels: readonly Visibility[],
		page: NewestPage,
	): Promise<Position[]> {
		return this.getMany(
			{ $and: [{ owner: user.uuid }, shownBy(user, levels), createdBefore<Position>(page)] },
			{ populate: ['owner'], orderBy: NEWEST_FIRST, limit: page.limit },
		);
	}
}

function shownBy(user: User, levels: readonly Visibility[]): FilterQuery<Position> {
	const exception: FilterQuery<Position> = { visibility: { $in: [...levels] } };

	return levels.includes(user.positionVisibility)
		? { $or: [exception, { visibility: null }] }
		: exception;
}
