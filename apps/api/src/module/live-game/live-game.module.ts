import { Module } from '@nestjs/common';

import { GameModule } from '../game/game.module';
import { SocketModule } from '../socket/socket.module';

import { LiveGameRefereeService } from './live-game-referee.service';
import { LiveGameController } from './live-game.controller';
import { LiveGameGateway } from './live-game.gateway';
import { IsPlayingClockGameUseCase } from './use-case/is-playing-clock-game.use-case';
import { ListLiveGamesUseCase } from './use-case/list-live-games.use-case';
import { OpenLiveGameUseCase } from './use-case/open-live-game.use-case';
import { PlayLiveMoveUseCase } from './use-case/play-live-move.use-case';
import { ResignLiveGameUseCase } from './use-case/resign-live-game.use-case';

@Module({
	imports: [GameModule, SocketModule],
	providers: [
		LiveGameRefereeService,
		LiveGameGateway,
		ListLiveGamesUseCase,
		OpenLiveGameUseCase,
		PlayLiveMoveUseCase,
		ResignLiveGameUseCase,
		IsPlayingClockGameUseCase,
	],
	exports: [LiveGameRefereeService, IsPlayingClockGameUseCase],
	controllers: [LiveGameController],
})
export class LiveGameModule {}
