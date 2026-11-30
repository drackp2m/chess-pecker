import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { User } from '../../user/user.entity';
import { Training } from '../training.entity';
import { TrainingRepository } from '../training.repository';

import { ListTrainingsUseCase } from './list-trainings.use-case';

describe('ListTrainingsUseCase', () => {
	let useCase: ListTrainingsUseCase;

	const trainingRepository = mock<TrainingRepository>();
	const user = new User({ uuid: 'user-uuid', username: 'drackp2m' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ListTrainingsUseCase,
				{ provide: TrainingRepository, useValue: trainingRepository },
			],
		}).compile();

		useCase = module.get(ListTrainingsUseCase);
	});

	beforeEach(() => {
		mockReset(trainingRepository);
	});

	it('answers nothing for a user who never trained', async () => {
		trainingRepository.getManyByUser.mockResolvedValue([]);

		expect(await useCase.execute(user)).toStrictEqual([]);
	});

	it("answers the caller's trainings", async () => {
		const training = new Training({ uuid: 'training-uuid', user });

		trainingRepository.getManyByUser.mockResolvedValue([training]);

		expect(await useCase.execute(user)).toStrictEqual([training]);
		expect(trainingRepository.getManyByUser).toHaveBeenCalledWith('user-uuid');
	});
});
