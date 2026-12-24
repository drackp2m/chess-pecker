import { Inject, Injectable, Logger } from '@nestjs/common';

import { Friendship } from '../../friendship/friendship.entity';
import { Game } from '../../game/game.entity';
import { GameInvitation } from '../../game-invitation/game-invitation.entity';
import { PuzzleShare } from '../../puzzle-share/puzzle-share.entity';
import { SocketGateway } from '../../socket/socket.gateway';
import { User } from '../../user/user.entity';
import { UserNotificationType } from '../definition/user-notification-type.enum';
import { UserNotification } from '../user-notification.entity';
import { UserNotificationRepository } from '../user-notification.repository';
import { presentNotification } from '../util/user-notification.util';

export interface NotificationDraft {
	readonly user: User;
	readonly type: UserNotificationType;
	readonly actor?: User;
	readonly share?: PuzzleShare;
	readonly invitation?: GameInvitation;
	readonly game?: Game;
	readonly friendship?: Friendship;
	readonly readAt?: Date;
}

/**
 * The one way a notice is written. It is exported by the module so whoever raises the event
 * owns the wording of it, and the inbox owns nothing but the reading.
 */
@Injectable()
export class CreateNotificationsUseCase {
	constructor(
		@Inject(UserNotificationRepository)
		private readonly userNotificationRepository: UserNotificationRepository,
		@Inject(SocketGateway)
		private readonly socketGateway: SocketGateway,
	) {}

	async execute(drafts: readonly NotificationDraft[]): Promise<void> {
		const notifications = drafts.map((draft) => new UserNotification({ ...draft }));

		await this.userNotificationRepository.insertMany(notifications);

		for (const notification of notifications) {
			this.announce(notification);
		}
	}

	private announce(notification: UserNotification): void {
		try {
			this.socketGateway
				.toUser(notification.user.uuid)
				.emit('notification:new', presentNotification(notification));
		} catch (error) {
			Logger.warn(
				`Could not announce notification ${notification.uuid}: ${String(error)}`,
				CreateNotificationsUseCase.name,
			);
		}
	}
}
