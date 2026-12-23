import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { LineageModule } from '../lineage/lineage.module';
import { UserModule } from '../user/user.module';

import { PositionController } from './position.controller';
import { Position } from './position.entity';
import { GetPositionUseCase } from './use-case/get-position.use-case';
import { ListPositionsOfUserUseCase } from './use-case/list-positions-of-user.use-case';

@Module({
	imports: [MikroOrmModule.forFeature([Position]), LineageModule, UserModule],
	providers: [GetPositionUseCase, ListPositionsOfUserUseCase],
	exports: [MikroOrmModule],
	controllers: [PositionController],
})
export class PositionModule {}
