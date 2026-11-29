import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { Training } from './training.entity';

export class TrainingRepository extends CustomRepository<Training> {
	async getManyByUser(userUuid: string): Promise<Training[]> {
		return this.getMany({ user: userUuid }, { orderBy: { createdAt: 'desc' } });
	}
}
