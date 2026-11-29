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
	round,
	seedTraining,
	slot,
	training,
} from '@app/testing/training.harness';
import { SealAttemptUseCase } from '@app/use-case/seal-attempt.use-case';

const SLOT = slot('cycle-1', 0);

const ROUND = round(1);

function cycleIdentity(cycleItemUuid = SLOT.uuid): AttemptIdentity {
	return {
		trainingUuid: TRAINING,
		kind: 'cycle',
		puzzleUuid: 'puzzle-L0',
		lichessId: 'L0',
		cycleItemUuid,
	};
}

function roundIdentity(): AttemptIdentity {
	return {
		trainingUuid: TRAINING,
		kind: 'calibration',
		puzzleUuid: 'puzzle-L0',
		lichessId: 'L0',
		roundUuid: ROUND.uuid,
	};
}

function draft(uuid: string, identity: AttemptIdentity): AttemptDraft {
	return { uuid, identity, createdAt: CREATED, position: 0 };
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

		await seedTraining(repository, { trainings: [training()], rounds: [ROUND], items: [SLOT] });

		attempts = TestBed.inject(PuzzleAttemptRepository);
		useCase = TestBed.inject(SealAttemptUseCase);
	});

	it('leaves the drafts of other slots where they are', async () => {
		await attempts.upsertDraft(draft('attempt-2', cycleIdentity('other-slot')), progress());

		await useCase.execute(draft('attempt-1', cycleIdentity()), outcome());

		await expect(attempts.list('attemptDraft')).resolves.toMatchObject([
			{ slotId: 'other-slot', uuid: 'attempt-2' },
		]);
	});

	it('turns the draft of a slot into its attempt, so the slot is never in both', async () => {
		await attempts.upsertDraft(draft('attempt-1', cycleIdentity()), progress());

		await useCase.execute(draft('attempt-1', cycleIdentity()), outcome());

		await expect(attempts.findDraft(cycleIdentity())).resolves.toBeUndefined();
		await expect(attempts.find('attempt', 'attempt-1')).resolves.toMatchObject({
			cycleItemUuid: SLOT.uuid,
			position: 0,
			durationMs: 4000,
			solved: true,
			closure: 'found',
			pendingSince: UPDATED,
		});
	});

	it('seals a calibration exercise under its round, where it is found again', async () => {
		await useCase.execute(draft('attempt-1', roundIdentity()), outcome());

		await expect(attempts.findClosed(roundIdentity())).resolves.toMatchObject({
			uuid: 'attempt-1',
			roundUuid: ROUND.uuid,
		});
	});
});
