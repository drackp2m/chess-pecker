import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { configureTrainingDatabase, seedTraining, training } from '@app/testing/training.harness';
import { AssertCatalogDownloadedUseCase } from '@app/use-case/assert-catalog-downloaded.use-case';
import { StartTrainingUseCase } from '@app/use-case/start-training.use-case';

async function configure(trainings: readonly TrainingRow[] = []) {
	const catalog = { execute: vi.fn(() => Promise.resolve()) };
	const repository = configureTrainingDatabase([
		{ provide: AssertCatalogDownloadedUseCase, useValue: catalog },
	]);

	await seedTraining(repository, { trainings });

	return { repository, catalog, useCase: TestBed.inject(StartTrainingUseCase) };
}

describe('StartTrainingUseCase', () => {
	it('refuses while the catalogue is not fully on this device, and writes nothing', async () => {
		const { repository, catalog, useCase } = await configure();
		const failure = new Error('not downloaded');

		catalog.execute.mockRejectedValueOnce(failure);

		await expect(useCase.execute()).rejects.toBe(failure);
		await expect(repository.listTrainings()).resolves.toEqual([]);
	});

	it('refuses while another training is in progress', async () => {
		const { useCase } = await configure([training('planning')]);

		await expect(useCase.execute()).rejects.toThrow('A training is already in progress');
	});

	it('opens a calibrating training that waits to go up', async () => {
		const { repository, useCase } = await configure();

		const started = await useCase.execute();

		expect(started.status).toBe('calibrating');
		expect(started.pendingSince).toBeInstanceOf(Date);
		await expect(repository.find('training', started.uuid)).resolves.toEqual(started);
	});

	it('opens a new one once the previous training is over', async () => {
		const { repository, useCase } = await configure([training('finished')]);

		await useCase.execute();

		await expect(repository.listTrainings()).resolves.toHaveLength(2);
	});
});
