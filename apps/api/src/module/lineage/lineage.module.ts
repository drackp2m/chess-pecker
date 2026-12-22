import { Module } from '@nestjs/common';

import { GetLineageUseCase } from './use-case/get-lineage.use-case';

@Module({
	providers: [GetLineageUseCase],
	exports: [GetLineageUseCase],
})
export class LineageModule {}
