import { Inject, Injectable } from '@nestjs/common';

import { SilenceFriendshipNotificationsUseCase } from '../../notification/use-case/silence-friendship-notifications.use-case';
import { FriendshipStatus } from '../definition/friendship-status.enum';
import { Friendship } from '../friendship.entity';
import { FriendshipRepository } from '../friendship.repository';

@Injectable()
export class CloseFriendshipUseCase {
	constructor(
		@Inject(FriendshipRepository)
		private readonly friendshipRepository: FriendshipRepository,
		@Inject(SilenceFriendshipNotificationsUseCase)
		private readonly silenceFriendshipNotificationsUseCase: SilenceFriendshipNotificationsUseCase,
	) {}

	async execute(friendship: Friendship): Promise<void> {
		await this.silenceFriendshipNotificationsUseCase.execute(friendship.uuid);

		friendship.status =
			FriendshipStatus.Pending === friendship.status
				? FriendshipStatus.Cancelled
				: FriendshipStatus.Ended;

		await this.friendshipRepository.update(friendship);
	}
}
