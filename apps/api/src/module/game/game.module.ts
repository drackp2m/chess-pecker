import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { Game } from './game.entity';

@Module({
	imports: [MikroOrmModule.forFeature([Game])],
	exports: [MikroOrmModule],
})
export class GameModule {}
