import { Module } from '@nestjs/common';

import { GameModule } from '../game/game.module';
import { NotificationModule } from '../notification/notification.module';
import { SocketModule } from '../socket/socket.module';

import { LiveGamePresenceService } from './live-game-presence.service';
import { LiveGameRefereeService } from './live-game-referee.service';
import { LiveGameController } from './live-game.controller';
import { LiveGameGateway } from './live-game.gateway';
import { AnnounceConnectionUseCase } from './use-case/announce-connection.use-case';
import { AnnounceDisconnectionUseCase } from './use-case/announce-disconnection.use-case';
import { AnswerDrawUseCase } from './use-case/answer-draw.use-case';
import { AnswerUndoUseCase } from './use-case/answer-undo.use-case';
import { AskUndoUseCase } from './use-case/ask-undo.use-case';
import { ClaimLiveGameUseCase } from './use-case/claim-live-game.use-case';
import { ExploreLiveGameUseCase } from './use-case/explore-live-game.use-case';
import { IsPlayingClockGameUseCase } from './use-case/is-playing-clock-game.use-case';
import { LeaveLiveGameUseCase } from './use-case/leave-live-game.use-case';
import { ListLiveGamesUseCase } from './use-case/list-live-games.use-case';
import { NotifyGameOverUseCase } from './use-case/notify-game-over.use-case';
import { OfferDrawUseCase } from './use-case/offer-draw.use-case';
import { OpenLiveGameUseCase } from './use-case/open-live-game.use-case';
import { PlayLiveMoveUseCase } from './use-case/play-live-move.use-case';
import { ResignLiveGameUseCase } from './use-case/resign-live-game.use-case';

@Module({
	imports: [GameModule, NotificationModule, SocketModule],
	providers: [
		LiveGamePresenceService,
		LiveGameRefereeService,
		LiveGameGateway,
		ListLiveGamesUseCase,
		OpenLiveGameUseCase,
		PlayLiveMoveUseCase,
		ExploreLiveGameUseCase,
		ResignLiveGameUseCase,
		ClaimLiveGameUseCase,
		OfferDrawUseCase,
		AnswerDrawUseCase,
		AskUndoUseCase,
		AnswerUndoUseCase,
		LeaveLiveGameUseCase,
		AnnounceConnectionUseCase,
		AnnounceDisconnectionUseCase,
		IsPlayingClockGameUseCase,
		NotifyGameOverUseCase,
	],
	exports: [LiveGameRefereeService, IsPlayingClockGameUseCase],
	controllers: [LiveGameController],
})
export class LiveGameModule {}
