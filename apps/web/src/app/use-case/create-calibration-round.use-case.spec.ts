import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { TrainingPolicy } from '@app/definition/training-policy.constant';
import {
	TRAINING,
	TrainingTree,
	configureTrainingDatabase,
	puzzle,
	round,
	seedTraining,
	training,
} from '@app/testing/training.harness';
import { CreateCalibrationRoundUseCase } from '@app/use-case/create-calibration-round.use-case';

const START = TrainingPolicy.explorationStartRating;

const RAISED = START + TrainingPolicy.explorationInitialStep;

async function configure(tree: TrainingTree) {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, {
		trainings: [training('calibrating')],
		puzzles: [puzzle('START', START), puzzle('RAISED', RAISED)],
		...tree,
	});

	return { repository, useCase: TestBed.inject(CreateCalibrationRoundUseCase) };
}

describe('CreateCalibrationRoundUseCase', () => {
	it('refuses a training that is no longer calibrating', async () => {
		const { useCase } = await configure({ trainings: [training('planning')] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow('The training is not calibrating');
	});

	it('refuses while the round before is still open', async () => {
		const { useCase } = await configure({ rounds: [round(1, { kind: 'exploration' })] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'A calibration round is already in progress',
		);
	});

	it('writes no round when the band cannot fill it', async () => {
		const { repository, useCase } = await configure({ puzzles: [] });

		await expect(useCase.execute(TRAINING)).rejects.toThrow(
			'Not enough local puzzles in that rating band',
		);
		await expect(repository.listRounds(TRAINING)).resolves.toEqual([]);
	});

	it('opens the first exploration at the starting rating, with one exercise', async () => {
		const { repository, useCase } = await configure({});

		const { round: opened, puzzles } = await useCase.execute(TRAINING);

		expect(opened).toMatchObject({
			index: 1,
			kind: 'exploration',
			rating: START,
			dealt: ['START'],
		});
		expect(opened.pendingSince).toBeInstanceOf(Date);
		expect(puzzles.map((dealt) => dealt.lichessId)).toEqual(['START']);
		await expect(repository.find('calibrationRound', opened.uuid)).resolves.toMatchObject({
			dealt: ['START'],
		});
	});

	it('numbers the next round after the closed ones and moves the band as they said', async () => {
		const { useCase } = await configure({
			rounds: [round(1, { kind: 'exploration', rating: START, outcome: 'raise' })],
		});

		const { round: opened, puzzles } = await useCase.execute(TRAINING);

		expect(opened).toMatchObject({ index: 2, kind: 'exploration', rating: RAISED });
		expect(puzzles.map((dealt) => dealt.lichessId)).toEqual(['RAISED']);
	});
});
