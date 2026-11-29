import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import {
	TrainingTree,
	attempt,
	configureTrainingDatabase,
	dealt,
	puzzles,
	round,
	seedTraining,
	training,
} from '@app/testing/training.harness';
import { GetCalibrationRoundPuzzlesUseCase } from '@app/use-case/get-calibration-round-puzzles.use-case';

const ROUND = round(1);

const DEALT = [0, 1, 2].map((position) => dealt(ROUND.uuid, position));

function playedInRound(lichessId: string) {
	return attempt(`attempt-${lichessId}`, { kind: 'calibration', roundUuid: ROUND.uuid, lichessId });
}

async function configure(tree: TrainingTree) {
	const repository = configureTrainingDatabase();

	await seedTraining(repository, {
		trainings: [training('calibrating')],
		rounds: [ROUND],
		dealt: DEALT,
		puzzles: puzzles(3),
		...tree,
	});

	return TestBed.inject(GetCalibrationRoundPuzzlesUseCase);
}

describe('GetCalibrationRoundPuzzlesUseCase', () => {
	it('refuses a round this device does not hold', async () => {
		const useCase = await configure({});

		await expect(useCase.execute('round-9')).rejects.toThrow('Unknown calibration round');
	});

	it('leaves out a dealt exercise the local catalogue does not have', async () => {
		const useCase = await configure({ puzzles: puzzles(2) });

		await expect(useCase.execute(ROUND.uuid)).resolves.toMatchObject({
			total: 3,
			attempted: 0,
			puzzles: [{ lichessId: 'L0' }, { lichessId: 'L1' }],
		});
	});

	it('deals every exercise of a round nobody has started', async () => {
		const useCase = await configure({});

		const { total, attempted, puzzles: left } = await useCase.execute(ROUND.uuid);

		expect({ total, attempted }).toEqual({ total: 3, attempted: 0 });
		expect(left.map((row) => row.lichessId)).toEqual(['L0', 'L1', 'L2']);
	});

	it('deals what is left of a round in its order, and says how far in it is', async () => {
		const useCase = await configure({ attempts: [playedInRound('L1')] });

		const { total, attempted, puzzles: left } = await useCase.execute(ROUND.uuid);

		expect({ total, attempted }).toEqual({ total: 3, attempted: 1 });
		expect(left.map((row) => row.lichessId)).toEqual(['L0', 'L2']);
	});
});
