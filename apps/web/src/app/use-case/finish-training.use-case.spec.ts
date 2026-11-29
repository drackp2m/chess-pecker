import { TestBed } from '@angular/core/testing';
import type { TrainingProgress, TrainingStatus } from '@chesspecker/api-definitions';
import { describe, expect, it, vi } from 'vitest';

import { TrainingPolicy } from '@app/definition/training-policy.constant';
import {
	TRAINING,
	completedCycles,
	configureTrainingDatabase,
	seedTraining,
	training,
	trainingProgress,
} from '@app/testing/training.harness';
import { FinishTrainingUseCase } from '@app/use-case/finish-training.use-case';
import { GetTrainingProgressUseCase } from '@app/use-case/get-training-progress.use-case';

const ENOUGH = completedCycles(TrainingPolicy.minCycles);

async function configure(progress: TrainingProgress, status: TrainingStatus = 'running') {
	const progressUseCase = { execute: vi.fn(() => Promise.resolve(progress)) };
	const repository = configureTrainingDatabase([
		{ provide: GetTrainingProgressUseCase, useValue: progressUseCase },
	]);

	await seedTraining(repository, { trainings: [training(status)] });

	return { repository, progressUseCase, useCase: TestBed.inject(FinishTrainingUseCase) };
}

describe('FinishTrainingUseCase', () => {
	it('refuses a training that has not run enough passes, and leaves it running', async () => {
		const { repository, useCase } = await configure(trainingProgress(ENOUGH.slice(1)));

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'The training has not run enough cycles yet',
		);
		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'running',
		});
	});

	it('refuses a training that is already over', async () => {
		const { useCase } = await configure(trainingProgress(ENOUGH), 'cancelled');

		await expect(useCase.execute(TRAINING)).rejects.toThrow('The training is already finished');
	});

	it('has nothing to finish for a training this device does not hold', async () => {
		const { useCase } = await configure(trainingProgress(ENOUGH));

		await expect(useCase.execute('training-9')).resolves.toBeUndefined();
	});

	it('finishes the training as completed while the passes still improve', async () => {
		const { repository, progressUseCase, useCase } = await configure(trainingProgress(ENOUGH));

		await useCase.execute(TRAINING);

		expect(progressUseCase.execute).toHaveBeenCalledWith(TRAINING);
		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'finished',
			finishedReason: 'completed',
			finishedAt: expect.any(Date),
		});
	});

	it('finishes the training as a plateau once the passes stopped improving', async () => {
		const { repository, useCase } = await configure(trainingProgress(ENOUGH, true));

		await useCase.execute(TRAINING);

		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'finished',
			finishedReason: 'plateau',
		});
	});
});
