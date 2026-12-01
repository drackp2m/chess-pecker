import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import {
	AttemptDraft,
	AttemptIdentity,
	AttemptOutcome,
	AttemptProgress,
} from '@app/definition/attempt-draft.type';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import {
	CREATED,
	TRAINING,
	UPDATED,
	configureTrainingDatabase,
	pass,
	round,
	seedTraining,
	training,
	trainingSet,
} from '@app/testing/training.harness';
import { SealAttemptUseCase } from '@app/use-case/seal-attempt.use-case';

const CYCLE = pass(1, { status: 'running', order: trainingSet(3) });

const ROUND = round(1);

function cycleIdentity(position = 0): AttemptIdentity {
	return {
		trainingUuid: TRAINING,
		kind: 'cycle',
		puzzleUuid: `puzzle-L${position.toString()}`,
		lichessId: `L${position.toString()}`,
		cycleUuid: CYCLE.uuid,
		position,
	};
}

function roundIdentity(): AttemptIdentity {
	return {
		trainingUuid: TRAINING,
		kind: 'calibration',
		puzzleUuid: 'puzzle-L0',
		lichessId: 'L0',
		roundUuid: ROUND.uuid,
		position: 0,
	};
}

function draft(uuid: string, identity: AttemptIdentity): AttemptDraft {
	return { uuid, identity, createdAt: CREATED };
}

function progress(): AttemptProgress {
	return {
		durationMs: 1200,
		updatedAt: UPDATED,
		record: ['d1d8'],
		freePlayRuns: [],
		hintUsed: false,
		mistakeCount: 0,
	};
}

function outcome(): AttemptOutcome {
	return { ...progress(), durationMs: 4000, solved: true, closure: 'found' };
}

describe('SealAttemptUseCase', () => {
	let attempts: PuzzleAttemptRepository;
	let useCase: SealAttemptUseCase;

	beforeEach(async () => {
		const repository = configureTrainingDatabase();

		await seedTraining(repository, { trainings: [training()], rounds: [ROUND], cycles: [CYCLE] });

		attempts = TestBed.inject(PuzzleAttemptRepository);
		useCase = TestBed.inject(SealAttemptUseCase);
	});

	it('leaves the drafts of other positions where they are', async () => {
		await attempts.upsertDraft(draft('attempt-2', cycleIdentity(1)), progress());

		await useCase.execute(draft('attempt-1', cycleIdentity()), outcome());

		await expect(attempts.list('attemptDraft')).resolves.toMatchObject([
			{ slotId: `${CYCLE.uuid}/1`, uuid: 'attempt-2' },
		]);
	});

	it('turns the draft of a position into its attempt, so it is never in both', async () => {
		await attempts.upsertDraft(draft('attempt-1', cycleIdentity()), progress());

		await useCase.execute(draft('attempt-1', cycleIdentity()), outcome());

		await expect(attempts.findDraft(cycleIdentity())).resolves.toBeUndefined();
		await expect(attempts.find('attempt', 'attempt-1')).resolves.toMatchObject({
			cycleUuid: CYCLE.uuid,
			position: 0,
			durationMs: 4000,
			solved: true,
			closure: 'found',
			pendingSince: UPDATED,
		});
	});

	it('seals a cycle exercise under its cycle and position, where it is found again', async () => {
		await useCase.execute(draft('attempt-1', cycleIdentity(2)), outcome());

		await expect(attempts.findClosed(cycleIdentity(2))).resolves.toMatchObject({
			uuid: 'attempt-1',
			lichessId: 'L2',
		});
		await expect(attempts.findClosed(cycleIdentity(1))).resolves.toBeUndefined();
	});

	it('seals a calibration exercise under its round, where it is found again', async () => {
		await useCase.execute(draft('attempt-1', roundIdentity()), outcome());

		await expect(attempts.findClosed(roundIdentity())).resolves.toMatchObject({
			uuid: 'attempt-1',
			roundUuid: ROUND.uuid,
			position: 0,
		});
	});
});
