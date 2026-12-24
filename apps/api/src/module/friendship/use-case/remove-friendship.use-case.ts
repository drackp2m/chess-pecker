import { Inject, Injectable } from '@nestjs/common';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { User } from '../../user/user.entity';
import { FriendshipStatus } from '../definition/friendship-status.enum';
import { FriendshipRepository } from '../friendship.repository';

import { CloseFriendshipUseCase } from './close-friendship.use-case';

const ACTIVE = [FriendshipStatus.Pending, FriendshipStatus.Accepted];

@Injectable()
export class RemoveFriendshipUseCase {
	constructor(
		@Inject(FriendshipRepository)
		private readonly friendshipRepository: FriendshipRepository,
		@Inject(CloseFriendshipUseCase)
		private readonly closeFriendshipUseCase: CloseFriendshipUseCase,
	) {}

	/**
	 * Unfriending, and cancelling an unanswered request. The row is marked rather than
	 * deleted, and the pair is free to ask again: the partial unique index skips closed ones.
	 */
	async execute(user: User, friendshipUuid: string): Promise<void> {
		const friendship = await this.friendshipRepository.getOne({ uuid: friendshipUuid });

		const isInvolved =
			friendship.requester.uuid === user.uuid || friendship.addressee.uuid === user.uuid;

		if (!isInvolved) {
			throw new ForbiddenException('not allowed', 'friendship');
		}

		if (!ACTIVE.includes(friendship.status)) {
			throw new NotFoundException('not exists', 'friendship');
		}

		await this.closeFriendshipUseCase.execute(friendship);
	}
}
