import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { LineageModule } from '../lineage/lineage.module';
import { UserModule } from '../user/user.module';

import { GameController } from './game.controller';
import { Game } from './game.entity';
import { GetGameUseCase } from './use-case/get-game.use-case';
import { ListGameExceptionsUseCase } from './use-case/list-game-exceptions.use-case';
import { ListGamesOfUserUseCase } from './use-case/list-games-of-user.use-case';
import { UpdateGameVisibilityUseCase } from './use-case/update-game-visibility.use-case';

@Module({
	imports: [MikroOrmModule.forFeature([Game]), LineageModule, UserModule],
	providers: [
		GetGameUseCase,
		ListGamesOfUserUseCase,
		ListGameExceptionsUseCase,
		UpdateGameVisibilityUseCase,
	],
	exports: [MikroOrmModule],
	controllers: [GameController],
})
export class GameModule {}
