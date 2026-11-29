import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { TrainingCalibrationRound } from './training-calibration-round.entity';

export class TrainingCalibrationRoundRepository extends CustomRepository<TrainingCalibrationRound> {
	async getManyByTraining(trainingUuid: string): Promise<TrainingCalibrationRound[]> {
		return this.getMany({ training: trainingUuid }, { orderBy: { index: 'asc' } });
	}
}
