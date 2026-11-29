import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { TrainingCycle } from './training-cycle.entity';

export class TrainingCycleRepository extends CustomRepository<TrainingCycle> {
	async getManyByTraining(trainingUuid: string): Promise<TrainingCycle[]> {
		return this.getMany({ training: trainingUuid }, { orderBy: { index: 'asc' } });
	}
}
