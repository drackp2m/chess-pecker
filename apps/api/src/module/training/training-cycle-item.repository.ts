import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { TrainingCycleItem } from './training-cycle-item.entity';

export class TrainingCycleItemRepository extends CustomRepository<TrainingCycleItem> {
	/** The order is materialized in full when the cycle is created, in one bulk insert. */
	async insertMany(items: TrainingCycleItem[]): Promise<TrainingCycleItem[]> {
		await this.entityManager.fork().persist(items).flush();

		return items;
	}

	async getManyByTraining(
		trainingUuid: string,
		receivedAfter?: Date,
	): Promise<TrainingCycleItem[]> {
		return this.getMany(
			{
				cycle: { training: trainingUuid },
				...(undefined === receivedAfter ? {} : { receivedAt: { $gt: receivedAfter } }),
			},
			{ orderBy: { position: 'asc' }, populate: ['trainingPuzzle.puzzle'] },
		);
	}
}
