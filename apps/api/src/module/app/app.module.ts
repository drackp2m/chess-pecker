import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { ConfigurationModule } from '../../shared/module/config/configuration.module';
import { MikroOrmFactory } from '../../shared/module/config/factory/mikro-orm.factory';
import { apiConfig } from '../../shared/module/config/register/api-config';
import { databaseConfig } from '../../shared/module/config/register/database-config';
import { jwtConfig } from '../../shared/module/config/register/jwt-config';
import { AuthModule } from '../auth/auth.module';
import { FriendshipModule } from '../friendship/friendship.module';
import { GameModule } from '../game/game.module';
import { GameInvitationModule } from '../game-invitation/game-invitation.module';
import { LiveGameModule } from '../live-game/live-game.module';
import { NotificationModule } from '../notification/notification.module';
import { PositionModule } from '../position/position.module';
import { PuzzleModule } from '../puzzle/puzzle.module';
import { PuzzleBookmarkModule } from '../puzzle-bookmark/puzzle-bookmark.module';
import { PuzzleShareModule } from '../puzzle-share/puzzle-share.module';
import { SyncModule } from '../sync/sync.module';
import { TrainingModule } from '../training/training.module';
import { UserModule } from '../user/user.module';
import { UserSettingModule } from '../user-setting/user-setting.module';

import { AppController } from './app.controller';

@Module({
	imports: [
		ConfigModule.forRoot({
			isGlobal: true,
			load: [databaseConfig, apiConfig, jwtConfig],
		}),
		MikroOrmModule.forRootAsync({
			useClass: MikroOrmFactory,
		}),
		ConfigurationModule,
		AuthModule,
		UserModule,
		UserSettingModule,
		FriendshipModule,
		PuzzleModule,
		PuzzleBookmarkModule,
		TrainingModule,
		GameModule,
		GameInvitationModule,
		LiveGameModule,
		PositionModule,
		SyncModule,
		NotificationModule,
		PuzzleShareModule,
	],
	controllers: [AppController],
})
export class AppModule {}
