import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { I18n, i18nRef } from '@app/i18n';
import {
	CATALOG_READY,
	TRAINING,
	configureTrainingDatabase,
	round,
	seedTraining,
	training,
} from '@app/testing/training.harness';
import { CreateCalibrationRoundUseCase } from '@app/use-case/create-calibration-round.use-case';
import { SelectTrainingSetUseCase } from '@app/use-case/select-training-set.use-case';
import { HttpError } from '@app/util/http-error';
import { LocalFailureError } from '@app/util/local-failure-error';

const FALLBACK = i18nRef(I18n.training.START_CYCLE_ERROR);

const CATALOG_EMPTY = { key: I18n.common.CATALOG_EMPTY };

async function calibratingTraining(): Promise<CreateCalibrationRoundUseCase> {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, { trainings: [training('calibrating')] });

	return TestBed.inject(CreateCalibrationRoundUseCase);
}

async function calibratedTraining(): Promise<SelectTrainingSetUseCase> {
	const repository = configureTrainingDatabase([CATALOG_READY]);

	await seedTraining(repository, {
		trainings: [training('planning')],
		rounds: [round(1, { outcome: 'accept' })],
	});

	return TestBed.inject(SelectTrainingSetUseCase);
}

async function refusalOf(run: () => Promise<unknown>) {
	try {
		await run();
	} catch (error) {
		expect(error).toBeInstanceOf(LocalFailureError);

		return HttpError.toRef(error, FALLBACK);
	}

	throw new Error('It resolved instead of refusing');
}

describe('an empty local catalogue', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('stops a calibration round with the reason the screen can print', async () => {
		const useCase = await calibratingTraining();

		expect(await refusalOf(() => useCase.execute(TRAINING))).toEqual(CATALOG_EMPTY);
	});

	it('stops the set selection with the same reason', async () => {
		const useCase = await calibratedTraining();

		expect(await refusalOf(() => useCase.execute(TRAINING, 10))).toEqual(CATALOG_EMPTY);
	});

	it('still falls back for anything that is not a local failure', () => {
		expect(HttpError.toRef(new Error('boom'), FALLBACK)).toEqual(FALLBACK);
	});
});
