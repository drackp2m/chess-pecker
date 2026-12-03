import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { Position } from './position.entity';

@Module({
	imports: [MikroOrmModule.forFeature([Position])],
	exports: [MikroOrmModule],
})
export class PositionModule {}
