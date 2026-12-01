import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import {
	TRAINING,
	TrainingTree,
	configureTrainingDatabase,
	pass,
	played,
	puzzles,
	seedTraining,
	training,
	trainingSet,
} from '@app/testing/training.harness';
import { GetNextCycleItemUseCase } from '@app/use-case/get-next-cycle-item.use-case';

const RUNNING = pass(1, { status: 'running', order: ['L2', 'L0', 'L1'] });

async function configure(tree: TrainingTree) {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, {
		trainings: [training('running', { set: trainingSet(3) })],
		cycles: [RUNNING],
		puzzles: puzzles(3),
		...tree,
	});

	return TestBed.inject(GetNextCycleItemUseCase);
}

describe('GetNextCycleItemUseCase', () => {
	it('refuses when no pass is in progress', async () => {
		const useCase = await configure({ cycles: [pass(1, { order: trainingSet(3) })] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow('There is no cycle in progress');
	});

	it('has nothing to hand out once every position is played', async () => {
		const useCase = await configure({ attempts: played(RUNNING) });

		await expect(useCase.execute(TRAINING)).resolves.toBeUndefined();
	});

	it('refuses a position whose exercise is missing from the local catalogue', async () => {
		const useCase = await configure({ puzzles: [] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'The next exercise is missing from the local catalog',
		);
	});

	it('hands out the first position nobody has played yet, with its exercise', async () => {
		const useCase = await configure({ attempts: played(RUNNING, [0]) });

		await expect(useCase.execute(TRAINING)).resolves.toMatchObject({
			cycle: { uuid: RUNNING.uuid },
			position: 1,
			puzzle: { lichessId: 'L0' },
		});
	});

	it('fills a gap left behind before going further', async () => {
		const useCase = await configure({ attempts: played(RUNNING, [0, 2]) });

		await expect(useCase.execute(TRAINING)).resolves.toMatchObject({
			position: 1,
			puzzle: { lichessId: 'L0' },
		});
	});
});
