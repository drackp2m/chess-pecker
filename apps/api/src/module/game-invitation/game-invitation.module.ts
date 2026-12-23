import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { FriendshipModule } from '../friendship/friendship.module';
import { LiveGameModule } from '../live-game/live-game.module';
import { NotificationModule } from '../notification/notification.module';
import { SocketModule } from '../socket/socket.module';

import { GameInvitationController } from './game-invitation.controller';
import { GameInvitation } from './game-invitation.entity';
import { AcceptGameInvitationUseCase } from './use-case/accept-game-invitation.use-case';
import { AnnounceGameInvitationUseCase } from './use-case/announce-game-invitation.use-case';
import { CancelGameInvitationUseCase } from './use-case/cancel-game-invitation.use-case';
import { CheckClockPlayersUseCase } from './use-case/check-clock-players.use-case';
import { ConfirmGameInvitationUseCase } from './use-case/confirm-game-invitation.use-case';
import { CreateGameInvitationUseCase } from './use-case/create-game-invitation.use-case';
import { DeclineGameInvitationUseCase } from './use-case/decline-game-invitation.use-case';
import { GetGameInvitationUseCase } from './use-case/get-game-invitation.use-case';
import { ListGameInvitationsUseCase } from './use-case/list-game-invitations.use-case';
import { PostponeGameInvitationUseCase } from './use-case/postpone-game-invitation.use-case';

@Module({
	imports: [
		MikroOrmModule.forFeature([GameInvitation]),
		FriendshipModule,
		LiveGameModule,
		NotificationModule,
		SocketModule,
	],
	providers: [
		AnnounceGameInvitationUseCase,
		CheckClockPlayersUseCase,
		ListGameInvitationsUseCase,
		GetGameInvitationUseCase,
		CreateGameInvitationUseCase,
		AcceptGameInvitationUseCase,
		ConfirmGameInvitationUseCase,
		PostponeGameInvitationUseCase,
		DeclineGameInvitationUseCase,
		CancelGameInvitationUseCase,
	],
	controllers: [GameInvitationController],
})
export class GameInvitationModule {}
