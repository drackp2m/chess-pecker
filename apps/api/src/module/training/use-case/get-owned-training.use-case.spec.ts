import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { ForbiddenException } from '../../../shared/exception/forbidden.exception';
import { NotFoundException } from '../../../shared/exception/not-found.exception';
import { User } from '../../user/user.entity';
import { Training } from '../training.entity';
import { TrainingRepository } from '../training.repository';

import { GetOwnedTrainingUseCase } from './get-owned-training.use-case';

describe('GetOwnedTrainingUseCase', () => {
	let useCase: GetOwnedTrainingUseCase;

	const trainingRepository = mock<TrainingRepository>();
	const owner = new User({ uuid: 'owner-uuid', username: 'drackp2m' });
	const stranger = new User({ uuid: 'stranger-uuid', username: 'other' });
	const training = new Training({ uuid: 'training-uuid', user: owner });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				GetOwnedTrainingUseCase,
				{ provide: TrainingRepository, useValue: trainingRepository },
			],
		}).compile();

		useCase = module.get(GetOwnedTrainingUseCase);
	});

	beforeEach(() => {
		mockReset(trainingRepository);
		trainingRepository.getOne.mockResolvedValue(training);
	});

	it('lets the not found through for a training that does not exist', async () => {
		trainingRepository.getOne.mockRejectedValue(new NotFoundException('not exists', 'training'));

		await expect(useCase.execute(owner, 'missing')).rejects.toThrow(NotFoundException);
	});

	it("refuses somebody else's training", async () => {
		const owned = useCase.execute(stranger, 'training-uuid');

		await expect(owned).rejects.toThrow(ForbiddenException);
		await expect(owned).rejects.toMatchObject({ response: { training: 'not allowed' } });
	});

	it('hands the training to its owner', async () => {
		expect(await useCase.execute(owner, 'training-uuid')).toBe(training);
		expect(trainingRepository.getOne).toHaveBeenCalledWith({ uuid: 'training-uuid' });
	});
});
