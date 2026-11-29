import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';

import { PuzzleAttempt } from './puzzle-attempt.entity';
import { TrainingCalibrationPuzzle } from './training-calibration-puzzle.entity';
import { TrainingCalibrationRound } from './training-calibration-round.entity';
import { TrainingCycleItem } from './training-cycle-item.entity';
import { TrainingCycle } from './training-cycle.entity';
import { TrainingGoal } from './training-goal.entity';
import { TrainingPuzzle } from './training-puzzle.entity';
import { TrainingController } from './training.controller';
import { Training } from './training.entity';
import { ApplySyncTimestampsUseCase } from './use-case/apply-sync-timestamps.use-case';
import { GetOwnedTrainingUseCase } from './use-case/get-owned-training.use-case';
import { ListTrainingAttemptsUseCase } from './use-case/list-training-attempts.use-case';
import { ListTrainingsUseCase } from './use-case/list-trainings.use-case';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			Training,
			TrainingGoal,
			TrainingCalibrationRound,
			TrainingCalibrationPuzzle,
			TrainingPuzzle,
			TrainingCycle,
			TrainingCycleItem,
			PuzzleAttempt,
		]),
	],
	providers: [
		GetOwnedTrainingUseCase,
		ListTrainingsUseCase,
		ListTrainingAttemptsUseCase,
		ApplySyncTimestampsUseCase,
	],
	// Shared with the sync module: its push writes these same tables, and its pull serves
	// a training's tree through the same ownership gate.
	exports: [MikroOrmModule, ApplySyncTimestampsUseCase, GetOwnedTrainingUseCase],
	controllers: [TrainingController],
})
export class TrainingModule {}
