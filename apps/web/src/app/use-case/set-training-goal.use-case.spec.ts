import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import {
	TRAINING,
	configureTrainingDatabase,
	goal,
	seedTraining,
	training,
} from '@app/testing/training.harness';
import { SetTrainingGoalUseCase } from '@app/use-case/set-training-goal.use-case';

async function configure() {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, { trainings: [training('planning')], goals: [goal()] });

	return { repository, useCase: TestBed.inject(SetTrainingGoalUseCase) };
}

describe('SetTrainingGoalUseCase', () => {
	it('keeps only the fields it was given', async () => {
		const { useCase } = await configure();

		const saved = await useCase.execute(TRAINING, { endDate: '2026-12-31' });

		expect(saved.endDate).toBe('2026-12-31');
		expect(saved).not.toHaveProperty('puzzlesPerDay');
	});

	it('adds the goal after the ones before it, which stay as history', async () => {
		const { repository, useCase } = await configure();

		const saved = await useCase.execute(TRAINING, { puzzlesPerDay: 20 });

		expect(saved.pendingSince).toBeInstanceOf(Date);
		await expect(repository.listGoals(TRAINING)).resolves.toHaveLength(2);
		await expect(repository.findCurrentGoal(TRAINING)).resolves.toMatchObject({
			uuid: saved.uuid,
			puzzlesPerDay: 20,
		});
	});
});
