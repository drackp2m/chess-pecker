import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import {
	TRAINING,
	TrainingTree,
	configureTrainingDatabase,
	puzzle,
	puzzles,
	round,
	seedTraining,
	training,
	trainingSet,
} from '@app/testing/training.harness';
import { AssertCatalogDownloadedUseCase } from '@app/use-case/assert-catalog-downloaded.use-case';
import { SelectTrainingSetUseCase } from '@app/use-case/select-training-set.use-case';

const ACCEPTED = round(3, { outcome: 'accept' });

async function configure(tree: TrainingTree) {
	const catalog = { execute: vi.fn(() => Promise.resolve()) };
	const repository = configureTrainingDatabase([
		{ provide: AssertCatalogDownloadedUseCase, useValue: catalog },
	]);

	await seedTraining(repository, {
		trainings: [training('planning')],
		rounds: [round(1, { outcome: 'raise' }), ACCEPTED],
		puzzles: puzzles(5, ACCEPTED.rating),
		...tree,
	});

	return { repository, catalog, useCase: TestBed.inject(SelectTrainingSetUseCase) };
}

describe('SelectTrainingSetUseCase', () => {
	it('refuses while the catalogue is not fully on this device', async () => {
		const { catalog, useCase } = await configure({});
		const failure = new Error('not downloaded');

		catalog.execute.mockRejectedValueOnce(failure);

		await expect(useCase.execute(TRAINING, 3)).rejects.toBe(failure);
	});

	it('refuses a training whose calibration is not finished', async () => {
		const { useCase } = await configure({ trainings: [training('calibrating')] });

		await expect(useCase.execute(TRAINING, 3)).rejects.toThrow('The calibration is not finished');
	});

	it('refuses a second set for the same training', async () => {
		const { useCase } = await configure({
			trainings: [training('planning', { set: trainingSet(3) })],
		});

		await expect(useCase.execute(TRAINING, 3)).rejects.toThrow('The set is already selected');
	});

	it('refuses without a round that settled the level', async () => {
		const { useCase } = await configure({ rounds: [round(1, { outcome: 'raise' })] });

		await expect(useCase.execute(TRAINING, 3)).rejects.toThrow('There is no calibrated rating');
	});

	it('draws the set from the settled band, as a list on the training', async () => {
		const { repository, useCase } = await configure({
			puzzles: [...puzzles(5, ACCEPTED.rating), puzzle('OUT', ACCEPTED.rating + 500)],
		});

		await expect(useCase.execute(TRAINING, 3)).resolves.toBe(3);

		const set = await repository.listSet(TRAINING);

		expect(set).toHaveLength(3);
		expect(set.every((lichessId) => 'OUT' !== lichessId)).toBe(true);
		expect(new Set(set).size).toBe(3);
	});

	it('leaves the training waiting to go up with its set', async () => {
		const { repository, useCase } = await configure({});

		await useCase.execute(TRAINING, 3);

		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			pendingSince: expect.any(Date),
			status: 'planning',
		});
	});

	it('settles for what the band has when it holds fewer than asked', async () => {
		const { repository, useCase } = await configure({});

		await expect(useCase.execute(TRAINING, 10)).resolves.toBe(5);
		await expect(repository.listSet(TRAINING)).resolves.toHaveLength(5);
	});
});
