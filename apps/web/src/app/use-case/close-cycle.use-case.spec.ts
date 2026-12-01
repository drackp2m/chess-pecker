import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { TrainingPolicy } from '@app/definition/training-policy.constant';
import {
	TRAINING,
	TrainingTree,
	configureTrainingDatabase,
	pass,
	played,
	seedTraining,
	training,
	trainingSet,
} from '@app/testing/training.harness';
import { CloseCycleUseCase } from '@app/use-case/close-cycle.use-case';

const RUNNING = pass(1, { status: 'running', order: trainingSet(3) });

async function configure(tree: TrainingTree) {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, {
		trainings: [training('running', { set: trainingSet(3) })],
		cycles: [RUNNING],
		...tree,
	});

	return { repository, useCase: TestBed.inject(CloseCycleUseCase) };
}

describe('CloseCycleUseCase', () => {
	it('says nothing is closed for a pass this device does not hold', async () => {
		const { useCase } = await configure({});

		await expect(useCase.execute(TRAINING, 'cycle-9')).resolves.toBe(false);
	});

	it('says a pass that was already closed is closed', async () => {
		const { useCase } = await configure({ cycles: [pass(1, { order: trainingSet(3) })] });

		await expect(useCase.execute(TRAINING, 'cycle-1')).resolves.toBe(true);
	});

	it('does not close a pass with a position nobody has played yet', async () => {
		const { repository, useCase } = await configure({ attempts: played(RUNNING, [0, 2]) });

		await expect(useCase.execute(TRAINING, RUNNING.uuid)).resolves.toBe(false);
		await expect(repository.find('cycle', RUNNING.uuid)).resolves.toMatchObject({
			status: 'running',
		});
	});

	it('does not count what was played in another pass', async () => {
		const other = pass(2, { status: 'running', order: trainingSet(3) });
		const { useCase } = await configure({ attempts: played(other) });

		await expect(useCase.execute(TRAINING, RUNNING.uuid)).resolves.toBe(false);
	});

	it('closes a pass whose every position is played', async () => {
		const { repository, useCase } = await configure({ attempts: played(RUNNING) });

		await expect(useCase.execute(TRAINING, RUNNING.uuid)).resolves.toBe(true);
		await expect(repository.find('cycle', RUNNING.uuid)).resolves.toMatchObject({
			status: 'finished',
		});
		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'running',
		});
	});

	it('finishes the training when the last pass it allows is closed', async () => {
		const last = pass(TrainingPolicy.maxCycles, { status: 'running', order: trainingSet(3) });
		const { repository, useCase } = await configure({ cycles: [last], attempts: played(last) });

		await expect(useCase.execute(TRAINING, last.uuid)).resolves.toBe(true);
		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'finished',
			finishedReason: 'max-cycles',
		});
	});
});
