import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { PuzzleRow } from '@app/repository/definition/puzzle-schema.interface';
import { TrainingRepository } from '@app/repository/training.repository';
import {
	TRAINING,
	TrainingTree,
	configureTrainingDatabase,
	goal,
	pass,
	puzzles,
	seedTraining,
	training,
	trainingSet,
} from '@app/testing/training.harness';
import { OrderCycleUseCase } from '@app/use-case/order-cycle.use-case';
import { StartCycleUseCase } from '@app/use-case/start-cycle.use-case';

async function configure(tree: TrainingTree) {
	const plan = {
		execute: vi.fn((set: readonly PuzzleRow[]) =>
			Promise.resolve(set.map((puzzle) => puzzle.lichessId)),
		),
	};
	const repository = configureTrainingDatabase([{ provide: OrderCycleUseCase, useValue: plan }]);

	await seedTraining(repository, {
		trainings: [training('planning', { set: trainingSet(3) })],
		goals: [goal()],
		puzzles: puzzles(3),
		...tree,
	});

	return { repository, plan, useCase: TestBed.inject(StartCycleUseCase) };
}

async function startedOrder(repository: TrainingRepository): Promise<readonly string[]> {
	return (await repository.findRunningCycle(TRAINING))?.order ?? [];
}

describe('StartCycleUseCase', () => {
	it('refuses a training that is still calibrating', async () => {
		const { useCase } = await configure({
			trainings: [training('calibrating', { set: trainingSet(3) })],
		});

		await expect(useCase.execute(TRAINING)).rejects.toThrow('The training is not ready for cycles');
	});

	it('refuses while another pass is in progress', async () => {
		const { useCase } = await configure({ cycles: [pass(1, { status: 'running' })] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow('A cycle is already in progress');
	});

	it('refuses the first pass of a training without a goal', async () => {
		const { useCase } = await configure({ goals: [] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'A goal is required before the first cycle',
		);
	});

	it('refuses a training with no set', async () => {
		const { useCase } = await configure({ trainings: [training('planning')] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow('The set is empty');
	});

	it('refuses a set whose exercises are not all in the local catalogue', async () => {
		const { useCase } = await configure({ puzzles: puzzles(2) });

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'The set is not fully replicated on this device',
		);
	});

	it('starts the first pass of a training that has none, with the whole set in order', async () => {
		const { repository, useCase } = await configure({});

		const started = await useCase.execute(TRAINING);

		expect(started).toMatchObject({ index: 1, status: 'running', order: ['L0', 'L1', 'L2'] });
		await expect(startedOrder(repository)).resolves.toEqual(['L0', 'L1', 'L2']);
		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'running',
		});
	});

	it('writes the pass and the training status as one commit', async () => {
		const { repository, useCase } = await configure({});
		const transaction = vi.spyOn(repository, 'transaction');

		await useCase.execute(TRAINING);

		const writes = transaction.mock.calls.filter(([, mode]) => 'readwrite' === mode);

		expect(writes).toHaveLength(1);
		expect(writes[0]?.[0]).toEqual(['cycle', 'training']);
	});

	it('keeps the order the plan builds from the pass before', async () => {
		const previous = pass(1, { order: trainingSet(3) });
		const { repository, plan, useCase } = await configure({
			trainings: [training('running', { set: trainingSet(3) })],
			cycles: [previous],
		});

		plan.execute.mockImplementation((set: readonly PuzzleRow[]) =>
			Promise.resolve(set.map((puzzle) => puzzle.lichessId).reverse()),
		);

		await expect(useCase.execute(TRAINING)).resolves.toMatchObject({ index: 2 });
		expect(plan.execute).toHaveBeenCalledWith(
			[
				expect.objectContaining({ lichessId: 'L0' }),
				expect.objectContaining({ lichessId: 'L1' }),
				expect.objectContaining({ lichessId: 'L2' }),
			],
			previous,
		);
		await expect(startedOrder(repository)).resolves.toEqual(['L2', 'L1', 'L0']);
	});
});
