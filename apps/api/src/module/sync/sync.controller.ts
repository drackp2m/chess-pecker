import {
	getSyncTrainingTreeRequestSchema,
	pushGamesRequestSchema,
	pushPositionsRequestSchema,
	pushTrainingRequestSchema,
	syncPageRequestSchema,
} from '@chesspecker/api-definitions';
import type {
	GetSyncTrainingTreeRequest,
	PushBatchResult,
	PushGamesRequestParsed,
	PushPositionsRequestParsed,
	PushTrainingRequestParsed,
	PushTrainingResult,
	SyncFriendGame,
	SyncGame,
	SyncPageRequestParsed,
	SyncPosition,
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
import { ListSyncedFriendGamesUseCase } from './use-case/list-synced-friend-games.use-case';
import { ListSyncedGamesUseCase } from './use-case/list-synced-games.use-case';
import { ListSyncedPositionsUseCase } from './use-case/list-synced-positions.use-case';
import { PushGamesUseCase } from './use-case/push-games.use-case';
import { PushPositionsUseCase } from './use-case/push-positions.use-case';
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
		@Inject(ListSyncedFriendGamesUseCase)
		private readonly listSyncedFriendGamesUseCase: ListSyncedFriendGamesUseCase,
		@Inject(GetSyncedGameUseCase)
		private readonly getSyncedGameUseCase: GetSyncedGameUseCase,
		@Inject(PushGamesUseCase)
		private readonly pushGamesUseCase: PushGamesUseCase,
		@Inject(ListSyncedPositionsUseCase)
		private readonly listSyncedPositionsUseCase: ListSyncedPositionsUseCase,
		@Inject(PushPositionsUseCase)
		private readonly pushPositionsUseCase: PushPositionsUseCase,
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
		@Query({ schema: syncPageRequestSchema }) query: SyncPageRequestParsed,
	): Promise<SyncGame[]> {
		return this.listSyncedGamesUseCase.execute(user, query);
	}

	@Get('game/:uuid')
	async getGame(@CurrentUser() user: User, @Param('uuid') uuid: string): Promise<SyncGame> {
		return this.getSyncedGameUseCase.execute(user, uuid);
	}

	@Get('friend-game')
	async listFriendGames(
		@CurrentUser() user: User,
		@Query({ schema: syncPageRequestSchema }) query: SyncPageRequestParsed,
	): Promise<SyncFriendGame[]> {
		return this.listSyncedFriendGamesUseCase.execute(user, query);
	}

	@Post('game')
	@UseGuards(SyncSchemaGuard)
	async pushGames(
		@CurrentUser() user: User,
		@Body({ schema: pushGamesRequestSchema }) pushRequest: PushGamesRequestParsed,
	): Promise<PushBatchResult> {
		return this.pushGamesUseCase.execute(user, pushRequest);
	}

	@Get('position')
	async listPositions(
		@CurrentUser() user: User,
		@Query({ schema: syncPageRequestSchema }) query: SyncPageRequestParsed,
	): Promise<SyncPosition[]> {
		return this.listSyncedPositionsUseCase.execute(user, query);
	}

	@Post('position')
	@UseGuards(SyncSchemaGuard)
	async pushPositions(
		@CurrentUser() user: User,
		@Body({ schema: pushPositionsRequestSchema }) pushRequest: PushPositionsRequestParsed,
	): Promise<PushBatchResult> {
		return this.pushPositionsUseCase.execute(user, pushRequest);
	}
}
