import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { LineageModule } from '../lineage/lineage.module';

import { PositionController } from './position.controller';
import { Position } from './position.entity';
import { GetPositionUseCase } from './use-case/get-position.use-case';

@Module({
	imports: [MikroOrmModule.forFeature([Position]), LineageModule],
	providers: [GetPositionUseCase],
	exports: [MikroOrmModule],
	controllers: [PositionController],
})
export class PositionModule {}
