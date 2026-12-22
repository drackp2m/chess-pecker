import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { LineageModule } from '../lineage/lineage.module';

import { GameController } from './game.controller';
import { Game } from './game.entity';
import { GetGameUseCase } from './use-case/get-game.use-case';

@Module({
	imports: [MikroOrmModule.forFeature([Game]), LineageModule],
	providers: [GetGameUseCase],
	exports: [MikroOrmModule],
	controllers: [GameController],
})
export class GameModule {}
