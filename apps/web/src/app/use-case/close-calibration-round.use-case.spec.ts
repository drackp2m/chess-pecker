import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	TRAINING,
	TrainingTree,
	attempt,
	configureTrainingDatabase,
	dealt,
	round,
	seedTraining,
	training,
} from '@app/testing/training.harness';
import { CloseCalibrationRoundUseCase } from '@app/use-case/close-calibration-round.use-case';

const EXPLORATION = round(1, { kind: 'exploration', rating: 1200 });

const REFINE = round(5, { rating: 1500 });

function playedIn(roundUuid: string, solved: readonly boolean[]): AttemptRow[] {
	return solved.map((isSolved, position) =>
		attempt(`${roundUuid}-attempt-${position.toString()}`, {
			kind: 'calibration',
			roundUuid,
			lichessId: `L${position.toString()}`,
			solved: isSolved,
		}),
	);
}

async function configure(tree: TrainingTree) {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, {
		trainings: [training('calibrating')],
		rounds: [EXPLORATION],
		dealt: [dealt(EXPLORATION.uuid, 0)],
		...tree,
	});

	return { repository, useCase: TestBed.inject(CloseCalibrationRoundUseCase) };
}

describe('CloseCalibrationRoundUseCase', () => {
	it('refuses a round this device does not hold', async () => {
		const { useCase } = await configure({});

		await expect(useCase.execute('round-9')).rejects.toThrow('Unknown calibration round');
	});

	it('keeps the round open while one of its exercises is unplayed', async () => {
		const { repository, useCase } = await configure({});

		await expect(useCase.execute(EXPLORATION.uuid)).resolves.toBe('pending');
		await expect(repository.find('calibrationRound', EXPLORATION.uuid)).resolves.toMatchObject({
			outcome: 'pending',
		});
	});

	it('gives back what a closed round said, without writing it again', async () => {
		const closed = { ...EXPLORATION, outcome: 'lower' as const };
		const { repository, useCase } = await configure({ rounds: [closed] });

		await expect(useCase.execute(EXPLORATION.uuid)).resolves.toBe('lower');
		await expect(repository.find('calibrationRound', EXPLORATION.uuid)).resolves.toEqual(closed);
	});

	it('raises the band after a solved exploration and keeps calibrating', async () => {
		const { repository, useCase } = await configure({
			attempts: playedIn(EXPLORATION.uuid, [true]),
		});

		await expect(useCase.execute(EXPLORATION.uuid)).resolves.toBe('raise');

		const stored = await repository.find('calibrationRound', EXPLORATION.uuid);

		expect(stored).toMatchObject({ outcome: 'raise' });
		expect(stored?.pendingSince).toBeInstanceOf(Date);
		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'calibrating',
		});
	});

	it('moves the training on to planning once a round accepts its band', async () => {
		const { repository, useCase } = await configure({
			rounds: [{ ...EXPLORATION, outcome: 'raise' }, REFINE],
			dealt: [0, 1, 2, 3, 4].map((position) => dealt(REFINE.uuid, position)),
			attempts: playedIn(REFINE.uuid, [true, true, true, true, false]),
		});

		await expect(useCase.execute(REFINE.uuid)).resolves.toBe('accept');
		await expect(repository.find('training', TRAINING)).resolves.toMatchObject({
			status: 'planning',
		});
	});
});
