import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import {
	TRAINING,
	TrainingTree,
	configureTrainingDatabase,
	pass,
	seedTraining,
	training,
} from '@app/testing/training.harness';
import { CancelTrainingUseCase } from '@app/use-case/cancel-training.use-case';

async function configure(tree: TrainingTree) {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, { trainings: [training('running')], ...tree });

	return { repository, useCase: TestBed.inject(CancelTrainingUseCase) };
}

describe('CancelTrainingUseCase', () => {
	it('refuses a training that is already over', async () => {
		const { useCase } = await configure({ trainings: [training('finished')] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow('The training is already finished');
	});

	it('has nothing to cancel for a training this device does not hold', async () => {
		const { useCase } = await configure({ trainings: [] });

		await expect(useCase.execute(TRAINING)).resolves.toBeUndefined();
	});

	it('cancels the training and leaves the passes it closed alone', async () => {
		const { repository, useCase } = await configure({ cycles: [pass(1)] });

		await useCase.execute(TRAINING);

		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'cancelled',
			finishedReason: 'cancelled',
		});
		await expect(repository.find('cycle', 'cycle-1')).resolves.toMatchObject({
			status: 'finished',
		});
	});

	it('abandons the pass in progress along with the training', async () => {
		const { repository, useCase } = await configure({
			cycles: [pass(1), pass(2, { status: 'running' })],
		});

		await useCase.execute(TRAINING);

		const abandoned = await repository.find('cycle', 'cycle-2');

		expect(abandoned).toMatchObject({ status: 'cancelled' });
		expect(abandoned?.pendingSince).toBeInstanceOf(Date);
	});
});
