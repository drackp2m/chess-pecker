import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { I18n } from '@app/i18n';
import {
	TRAINING,
	TrainingTree,
	configureTrainingDatabase,
	pass,
	played,
	puzzles,
	seedTraining,
	slots,
	training,
	trainingSet,
} from '@app/testing/training.harness';
import { GetNextCycleItemUseCase } from '@app/use-case/get-next-cycle-item.use-case';

const RUNNING = pass(1, { status: 'running', expectedItems: 3 });

async function configure(tree: TrainingTree) {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, {
		trainings: [training('running')],
		set: trainingSet(3),
		cycles: [RUNNING],
		puzzles: puzzles(3),
		...tree,
	});

	return TestBed.inject(GetNextCycleItemUseCase);
}

describe('GetNextCycleItemUseCase', () => {
	it('refuses when no pass is in progress', async () => {
		const useCase = await configure({ cycles: [pass(1)] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow('There is no cycle in progress');
	});

	it('refuses to hand out an exercise from a pass missing slots', async () => {
		const useCase = await configure({ items: slots(RUNNING.uuid, 2) });

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'The cycle is missing slots on this device and has to be repaired',
		);
	});

	it('says what to do about it, instead of leaving a generic failure behind', async () => {
		const useCase = await configure({ items: slots(RUNNING.uuid, 2) });

		await expect(useCase.execute(TRAINING)).rejects.toMatchObject({
			ref: { key: I18n.training.CYCLE_NEEDS_REPAIR },
		});
	});

	it('refuses a slot whose exercise is missing from the local catalogue', async () => {
		const useCase = await configure({ items: slots(RUNNING.uuid, 3), puzzles: [] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'The next exercise is missing from the local catalog',
		);
	});

	it('has nothing to hand out once every slot is played', async () => {
		const items = slots(RUNNING.uuid, 3);
		const useCase = await configure({ items, attempts: played(items) });

		await expect(useCase.execute(TRAINING)).resolves.toBeUndefined();
	});

	it('hands out the first slot nobody has played yet, with its exercise', async () => {
		const items = slots(RUNNING.uuid, 3);
		const useCase = await configure({ items, attempts: played(items.slice(0, 1)) });

		await expect(useCase.execute(TRAINING)).resolves.toMatchObject({
			cycle: { uuid: RUNNING.uuid },
			item: { position: 1, lichessId: 'L1' },
			puzzle: { lichessId: 'L1' },
		});
	});
});
