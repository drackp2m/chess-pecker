import {
	getSyncGamesRequestSchema,
	getSyncTrainingTreeRequestSchema,
	pushGamesRequestSchema,
	pushTrainingRequestSchema,
} from '@chesspecker/api-definitions';
import type {
	GetSyncGamesRequestParsed,
	GetSyncTrainingTreeRequest,
	PushGamesRequestParsed,
	PushGamesResult,
	PushTrainingRequestParsed,
	PushTrainingResult,
	SyncGame,
	SyncSummary,
} from '@chesspecker/api-definitions';
import { Body, Controller, Get, Inject, Param, Post, Query, UseGuards } from '@nestjs/common';

import { SyncSchemaGuard } from '../../shared/guard/sync-schema.guard';
import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { GetOwnedTrainingUseCase } from '../training/use-case/get-owned-training.use-case';
import { User } from '../user/user.entity';

import { SyncTrainingTree } from './definition/sync-training-tree.interface';
import { GetSyncSummaryUseCase } from './use-case/get-sync-summary.use-case';
import { GetSyncedGameUseCase } from './use-case/get-synced-game.use-case';
import { GetTrainingTreeUseCase } from './use-case/get-training-tree.use-case';
import { ListSyncedGamesUseCase } from './use-case/list-synced-games.use-case';
import { PushGamesUseCase } from './use-case/push-games.use-case';
import { PushTrainingTreeUseCase } from './use-case/push-training-tree.use-case';

/**
 * The replica's store. No training happens here: it keeps what the device already decided,
 * which is where the domain lives.
 */
@Controller('sync')
export class SyncController {
	constructor(
		@Inject(GetSyncSummaryUseCase)
		private readonly getSyncSummaryUseCase: GetSyncSummaryUseCase,
		@Inject(GetOwnedTrainingUseCase)
		private readonly getOwnedTrainingUseCase: GetOwnedTrainingUseCase,
		@Inject(GetTrainingTreeUseCase)
		private readonly getTrainingTreeUseCase: GetTrainingTreeUseCase,
		@Inject(PushTrainingTreeUseCase)
		private readonly pushTrainingTreeUseCase: PushTrainingTreeUseCase,
		@Inject(ListSyncedGamesUseCase)
		private readonly listSyncedGamesUseCase: ListSyncedGamesUseCase,
		@Inject(GetSyncedGameUseCase)
		private readonly getSyncedGameUseCase: GetSyncedGameUseCase,
		@Inject(PushGamesUseCase)
		private readonly pushGamesUseCase: PushGamesUseCase,
	) {}

	/** What is here: per table, how far the server clock reaches and how many rows there are. */
	@Get()
	async getSummary(@CurrentUser() user: User): Promise<SyncSummary> {
		return this.getSyncSummaryUseCase.execute(user);
	}

	@Get('training/:uuid')
	async getTrainingTree(
		@CurrentUser() user: User,
		@Param('uuid') uuid: string,
		@Query({ schema: getSyncTrainingTreeRequestSchema }) query: GetSyncTrainingTreeRequest<Date>,
	): Promise<SyncTrainingTree> {
		const training = await this.getOwnedTrainingUseCase.execute(user, uuid);

		return this.getTrainingTreeUseCase.execute(training, query.since);
	}

	@Post('training')
	@UseGuards(SyncSchemaGuard)
	async pushTraining(
		@CurrentUser() user: User,
		@Body({ schema: pushTrainingRequestSchema }) pushRequest: PushTrainingRequestParsed,
	): Promise<PushTrainingResult> {
		return this.pushTrainingTreeUseCase.execute(user, pushRequest);
	}

	@Get('game')
	async listGames(
		@CurrentUser() user: User,
		@Query({ schema: getSyncGamesRequestSchema }) query: GetSyncGamesRequestParsed,
	): Promise<SyncGame[]> {
		return this.listSyncedGamesUseCase.execute(user, query);
	}

	@Get('game/:uuid')
	async getGame(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<SyncGame> {
		return this.getSyncedGameUseCase.execute(user, uuid);
	}

	@Post('game')
	@UseGuards(SyncSchemaGuard)
	async pushGames(
		@CurrentUser() user: User,
		@Body({ schema: pushGamesRequestSchema }) pushRequest: PushGamesRequestParsed,
	): Promise<PushGamesResult> {
		return this.pushGamesUseCase.execute(user, pushRequest);
	}
}
