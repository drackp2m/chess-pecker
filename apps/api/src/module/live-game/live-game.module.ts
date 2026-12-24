import { Module } from '@nestjs/common';

import { GameModule } from '../game/game.module';
import { SocketModule } from '../socket/socket.module';

import { LiveGamePresenceService } from './live-game-presence.service';
import { LiveGameRefereeService } from './live-game-referee.service';
import { LiveGameController } from './live-game.controller';
import { LiveGameGateway } from './live-game.gateway';
import { AnnounceConnectionUseCase } from './use-case/announce-connection.use-case';
import { AnnounceDisconnectionUseCase } from './use-case/announce-disconnection.use-case';
import { AnswerDrawUseCase } from './use-case/answer-draw.use-case';
import { AnswerVariantUseCase } from './use-case/answer-variant.use-case';
import { AskVariantUseCase } from './use-case/ask-variant.use-case';
import { ClaimLiveGameUseCase } from './use-case/claim-live-game.use-case';
import { IsPlayingClockGameUseCase } from './use-case/is-playing-clock-game.use-case';
import { LeaveLiveGameUseCase } from './use-case/leave-live-game.use-case';
import { ListLiveGamesUseCase } from './use-case/list-live-games.use-case';
import { OfferDrawUseCase } from './use-case/offer-draw.use-case';
import { OpenLiveGameUseCase } from './use-case/open-live-game.use-case';
import { PlayLiveMoveUseCase } from './use-case/play-live-move.use-case';
import { ResignLiveGameUseCase } from './use-case/resign-live-game.use-case';

@Module({
	imports: [GameModule, SocketModule],
	providers: [
		LiveGamePresenceService,
		LiveGameRefereeService,
		LiveGameGateway,
		ListLiveGamesUseCase,
		OpenLiveGameUseCase,
		PlayLiveMoveUseCase,
		ResignLiveGameUseCase,
		ClaimLiveGameUseCase,
		OfferDrawUseCase,
		AnswerDrawUseCase,
		AskVariantUseCase,
		AnswerVariantUseCase,
		LeaveLiveGameUseCase,
		AnnounceConnectionUseCase,
		AnnounceDisconnectionUseCase,
		IsPlayingClockGameUseCase,
	],
	exports: [LiveGameRefereeService, IsPlayingClockGameUseCase],
	controllers: [LiveGameController],
})
export class LiveGameModule {}
