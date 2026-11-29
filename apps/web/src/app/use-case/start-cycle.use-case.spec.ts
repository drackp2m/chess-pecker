import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { TrainingPuzzleRow } from '@app/repository/definition/training-schema.interface';
import { TrainingRepository } from '@app/repository/training.repository';
import {
	TRAINING,
	TrainingTree,
	configureTrainingDatabase,
	goal,
	pass,
	seedTraining,
	training,
	trainingSet,
} from '@app/testing/training.harness';
import { OrderCycleUseCase } from '@app/use-case/order-cycle.use-case';
import { StartCycleUseCase } from '@app/use-case/start-cycle.use-case';

async function configure(tree: TrainingTree) {
	const plan = {
		execute: vi.fn((entries: readonly TrainingPuzzleRow[]) => Promise.resolve([...entries])),
	};
	const repository = configureTrainingDatabase([{ provide: OrderCycleUseCase, useValue: plan }]);

	await seedTraining(repository, {
		trainings: [training('planning')],
		goals: [goal()],
		...tree,
	});

	return { repository, plan, useCase: TestBed.inject(StartCycleUseCase) };
}

async function startedSlots(repository: TrainingRepository) {
	const running = await repository.findRunningCycle(TRAINING);

	return undefined === running ? [] : repository.listItems(running.uuid);
}

describe('StartCycleUseCase', () => {
	it('refuses a training that is still calibrating', async () => {
		const { useCase } = await configure({
			trainings: [training('calibrating')],
			set: trainingSet(3),
		});

		await expect(useCase.execute(TRAINING)).rejects.toThrow('The training is not ready for cycles');
	});

	it('refuses while another pass is in progress', async () => {
		const { useCase } = await configure({
			set: trainingSet(3),
			cycles: [pass(1, { status: 'running' })],
		});

		await expect(useCase.execute(TRAINING)).rejects.toThrow('A cycle is already in progress');
	});

	it('refuses the first pass of a training without a goal', async () => {
		const { useCase } = await configure({ goals: [], set: trainingSet(3) });

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'A goal is required before the first cycle',
		);
	});

	it('refuses an empty set before looking at any pass', async () => {
		const { useCase } = await configure({ cycles: [pass(1, { expectedItems: 10 })] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow('The set is empty');
	});

	it('refuses to start while the set is still coming down', async () => {
		const { useCase } = await configure({
			cycles: [pass(1, { expectedItems: 10 })],
			set: trainingSet(6),
		});

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'The set is not fully replicated on this device',
		);
	});

	it('starts the first pass of a training that has none', async () => {
		const { repository, useCase } = await configure({ set: trainingSet(3) });

		const started = await useCase.execute(TRAINING);

		expect(started).toMatchObject({ index: 1, status: 'running', expectedItems: 3 });
		await expect(startedSlots(repository)).resolves.toHaveLength(3);
		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'running',
		});
	});

	it('writes the pass, its slots and the training status as one commit', async () => {
		const { repository, useCase } = await configure({ set: trainingSet(3) });
		const transaction = vi.spyOn(repository, 'transaction');

		await useCase.execute(TRAINING);

		const writes = transaction.mock.calls.filter(([, mode]) => 'readwrite' === mode);

		expect(writes).toHaveLength(1);
		expect(writes[0]?.[0]).toEqual(['cycle', 'cycleItem', 'training']);
	});

	it('lays the slots out in the order the plan builds from the pass before', async () => {
		const previous = pass(1, { expectedItems: 3 });
		const { repository, plan, useCase } = await configure({
			set: trainingSet(3),
			cycles: [previous],
		});

		plan.execute.mockImplementation((entries: readonly TrainingPuzzleRow[]) =>
			Promise.resolve([...entries].reverse()),
		);

		await useCase.execute(TRAINING);

		expect(plan.execute).toHaveBeenCalledWith(expect.any(Array), previous);
		await expect(startedSlots(repository)).resolves.toMatchObject([
			{ lichessId: 'L2', position: 0 },
			{ lichessId: 'L1', position: 1 },
			{ lichessId: 'L0', position: 2 },
		]);
	});

	it('does not read a truncated pass as a set that shrank', async () => {
		const { useCase } = await configure({
			set: trainingSet(10),
			cycles: [pass(1, { expectedItems: 10 }), pass(2, { expectedItems: 4 })],
		});

		await expect(useCase.execute(TRAINING)).resolves.toMatchObject({
			index: 3,
			expectedItems: 10,
		});
	});

	it('takes the set as it is when no pass says what to expect', async () => {
		const { useCase } = await configure({ set: trainingSet(4), cycles: [pass(1)] });

		await expect(useCase.execute(TRAINING)).resolves.toMatchObject({ expectedItems: 4 });
	});
});
