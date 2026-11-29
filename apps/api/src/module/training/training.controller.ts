import { getTrainingAttemptsRequestSchema } from '@chesspecker/api-definitions';
import type { GetTrainingAttemptsRequest } from '@chesspecker/api-definitions';
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';
import { User } from '../user/user.entity';

import { TrainingAttemptHistory } from './definition/training-attempt-history.interface';
import { Training } from './training.entity';
import { GetOwnedTrainingUseCase } from './use-case/get-owned-training.use-case';
import { ListTrainingAttemptsUseCase } from './use-case/list-training-attempts.use-case';
import { ListTrainingsUseCase } from './use-case/list-trainings.use-case';

@Controller('training')
export class TrainingController {
	constructor(
		@Inject(ListTrainingsUseCase)
		private readonly listTrainingsUseCase: ListTrainingsUseCase,
		@Inject(GetOwnedTrainingUseCase)
		private readonly getOwnedTrainingUseCase: GetOwnedTrainingUseCase,
		@Inject(ListTrainingAttemptsUseCase)
		private readonly listTrainingAttemptsUseCase: ListTrainingAttemptsUseCase,
	) {}

	@Get()
	async list(@CurrentUser() user: User): Promise<Training[]> {
		return this.listTrainingsUseCase.execute(user);
	}

	/**
	 * The closed-exercise history a bare device rebuilds from, so the exercise travels inside
	 * each attempt: whoever asks may not have it in their catalogue.
	 */
	@Get(':uuid/attempt')
	async listAttempts(
		@CurrentUser() user: User,
		@Param('uuid') uuid: string,
		@Query({ schema: getTrainingAttemptsRequestSchema }) query: GetTrainingAttemptsRequest,
	): Promise<TrainingAttemptHistory> {
		const training = await this.getOwnedTrainingUseCase.execute(user, uuid);

		return this.listTrainingAttemptsUseCase.execute(training, query);
	}
}
