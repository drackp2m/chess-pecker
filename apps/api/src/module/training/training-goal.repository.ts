import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { TrainingGoal } from './training-goal.entity';

export class TrainingGoalRepository extends CustomRepository<TrainingGoal> {
	async getManyByTraining(trainingUuid: string): Promise<TrainingGoal[]> {
		return this.getMany({ training: trainingUuid }, { orderBy: { createdAt: 'asc' } });
	}
}
