import { REPLICA_GAME_KINDS } from '@chesspecker/api-definitions';
import type { Visibility } from '@chesspecker/api-definitions';
import type { FilterQuery } from '@mikro-orm/core';

import { CustomRepository } from '../../shared/util/custom-entity.repository';
import { NEWEST_FIRST, NewestPage, createdBefore } from '../../shared/util/newest-page';
import { SYNC_PAGE_ORDER, SyncPage, changedSince } from '../../shared/util/sync-page';
import type { User } from '../user/user.entity';

import { Game } from './game.entity';

export interface FriendGameSummary {
	readonly receivedAt: Date | null;
	readonly count: number;
}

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

	async getManyShownBy(
		user: User,
		levels: readonly Visibility[],
		page: NewestPage,
	): Promise<Game[]> {
		return this.getMany(
			{ $and: [shownBy(user, levels), createdBefore<Game>(page)] },
			{ populate: ['owner', 'white', 'black'], orderBy: NEWEST_FIRST, limit: page.limit },
		);
	}

	async getManyExceptionsOf(userUuid: string, page: NewestPage): Promise<Game[]> {
		return this.getMany(
			{ $and: [exceptionsOf(userUuid), createdBefore<Game>(page)] },
			{ populate: ['owner', 'white', 'black'], orderBy: NEWEST_FIRST, limit: page.limit },
		);
	}

	async countExceptionsOf(userUuid: string): Promise<number> {
		return this.entityManager.fork().count(Game, exceptionsOf(userUuid));
	}

	async updateVisibility(
		userUuid: string,
		uuid: string,
		visibility: Visibility | null,
	): Promise<void> {
		const { white } = await this.getOne({
			uuid,
			$or: [{ white: userUuid }, { black: userUuid }],
		});

		const isWhite = userUuid === white?.uuid;

		await this.entityManager
			.fork()
			.nativeUpdate(
				Game,
				{ uuid },
				isWhite ? { whiteVisibility: visibility } : { blackVisibility: visibility },
			);
	}

	async getManyLiveOf(userUuid: string): Promise<Game[]> {
		return this.getMany(
			{
				kind: 'friend',
				status: 'playing',
				$or: [{ white: userUuid }, { black: userUuid }],
			},
			{ populate: ['white', 'black'], orderBy: { updatedAt: 'desc', uuid: 'desc' } },
		);
	}

	async getManyFinishedWithFriends(userUuid: string, page: SyncPage): Promise<Game[]> {
		return this.getMany(
			{ $and: [finishedWithFriends(userUuid), changedSince<Game>(page)] },
			{ populate: ['white', 'black'], orderBy: SYNC_PAGE_ORDER, limit: page.limit },
		);
	}

	async summarizeFinishedWithFriends(userUuid: string): Promise<FriendGameSummary> {
		const [[latest], count] = await this.entityManager
			.fork()
			.findAndCount(Game, finishedWithFriends(userUuid), {
				fields: ['receivedAt'],
				orderBy: { receivedAt: 'desc' },
				limit: 1,
			});

		return { receivedAt: latest?.receivedAt ?? null, count };
	}

	async getOwnedReplica(ownerUuid: string, uuid: string): Promise<Game> {
		return this.getOne({ uuid, owner: ownerUuid, kind: { $in: [...REPLICA_GAME_KINDS] } });
	}
}

function finishedWithFriends(userUuid: string): FilterQuery<Game> {
	return {
		kind: 'friend',
		status: 'over',
		$or: [{ white: userUuid }, { black: userUuid }],
	};
}

function exceptionsOf(userUuid: string): FilterQuery<Game> {
	return {
		$or: [
			{ white: userUuid, whiteVisibility: { $ne: null } },
			{ black: userUuid, blackVisibility: { $ne: null } },
		],
	};
}

function shownBy({ uuid, gameVisibility }: User, levels: readonly Visibility[]): FilterQuery<Game> {
	const exceptions: FilterQuery<Game>[] = [
		{ white: uuid, whiteVisibility: { $in: [...levels] } },
		{ black: uuid, blackVisibility: { $in: [...levels] } },
	];
	const inherited: FilterQuery<Game>[] = [
		{ white: uuid, whiteVisibility: null },
		{ black: uuid, blackVisibility: null },
		{ owner: uuid, kind: 'imported' },
	];

	return { $or: levels.includes(gameVisibility) ? [...exceptions, ...inherited] : exceptions };
}
