import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { SocketModule } from '../socket/socket.module';

import { NotificationController } from './notification.controller';
import { CreateNotificationsUseCase } from './use-case/create-notifications.use-case';
import { ListNotificationsUseCase } from './use-case/list-notifications.use-case';
import { ReadNotificationsUseCase } from './use-case/read-notifications.use-case';
import { SilenceFriendshipNotificationsUseCase } from './use-case/silence-friendship-notifications.use-case';
import { UserNotification } from './user-notification.entity';

/**
 * Writing is exported and reading is not: whoever raises an event says what the notice
 * means, while listing and marking read belong to the inbox alone.
 */
@Module({
	imports: [MikroOrmModule.forFeature([UserNotification]), SocketModule],
	providers: [
		CreateNotificationsUseCase,
		ListNotificationsUseCase,
		ReadNotificationsUseCase,
		SilenceFriendshipNotificationsUseCase,
	],
	exports: [CreateNotificationsUseCase, SilenceFriendshipNotificationsUseCase],
	controllers: [NotificationController],
})
export class NotificationModule {}
