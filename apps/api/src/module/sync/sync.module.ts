import { Module } from '@nestjs/common';

import { GameModule } from '../game/game.module';
import { PositionModule } from '../position/position.module';
import { PuzzleModule } from '../puzzle/puzzle.module';
import { TrainingModule } from '../training/training.module';

import { SyncController } from './sync.controller';
import { GetSyncSummaryUseCase } from './use-case/get-sync-summary.use-case';
import { GetSyncedGameUseCase } from './use-case/get-synced-game.use-case';
import { GetTrainingTreeUseCase } from './use-case/get-training-tree.use-case';
import { ListSyncedFriendGamesUseCase } from './use-case/list-synced-friend-games.use-case';
import { ListSyncedGamesUseCase } from './use-case/list-synced-games.use-case';
import { ListSyncedPositionsUseCase } from './use-case/list-synced-positions.use-case';
import { PushCalibrationBranchUseCase } from './use-case/push-calibration-branch.use-case';
import { PushCycleBranchUseCase } from './use-case/push-cycle-branch.use-case';
import { PushGamesUseCase } from './use-case/push-games.use-case';
import { PushPositionsUseCase } from './use-case/push-positions.use-case';
import { PushSyncAttemptUseCase } from './use-case/push-sync-attempt.use-case';
import { PushTrainingTreeUseCase } from './use-case/push-training-tree.use-case';

@Module({
	imports: [TrainingModule, PuzzleModule, GameModule, PositionModule],
	providers: [
		GetSyncSummaryUseCase,
		GetTrainingTreeUseCase,
		PushTrainingTreeUseCase,
		PushCalibrationBranchUseCase,
		PushCycleBranchUseCase,
		PushSyncAttemptUseCase,
		PushGamesUseCase,
		ListSyncedGamesUseCase,
		ListSyncedFriendGamesUseCase,
		GetSyncedGameUseCase,
		PushPositionsUseCase,
		ListSyncedPositionsUseCase,
	],
	controllers: [SyncController],
})
export class SyncModule {}
