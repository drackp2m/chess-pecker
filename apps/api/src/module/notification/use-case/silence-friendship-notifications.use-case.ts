import { Inject, Injectable } from '@nestjs/common';

import { GenerateNowDateUseCase } from '../../../shared/use-case/generate-now-date.use-case';
import { UserNotificationRepository } from '../user-notification.repository';

@Injectable()
export class SilenceFriendshipNotificationsUseCase {
	constructor(
		@Inject(UserNotificationRepository)
		private readonly userNotificationRepository: UserNotificationRepository,
	) {}

	async execute(friendshipUuid: string): Promise<void> {
		await this.userNotificationRepository.markReadOfFriendship(
			friendshipUuid,
			new GenerateNowDateUseCase().execute(),
		);
	}
}
