import { describe, expect, it } from 'vitest';

import { TrainingPolicy } from '@app/definition/training-policy.constant';
import {
	completedCycles,
	cycleProgress,
	training,
	trainingProgress,
} from '@app/testing/training.harness';
import {
	isActiveTraining,
	resolveFinishReason,
	toFinishedTraining,
} from '@app/util/training/training-status';

const NOW = new Date('2026-08-25T09:00:00.000Z');

describe('isActiveTraining', () => {
	it('counts a training as active until it is finished or cancelled', () => {
		expect(isActiveTraining(training('finished'))).toBe(false);
		expect(isActiveTraining(training('cancelled'))).toBe(false);
		expect(isActiveTraining(training('calibrating'))).toBe(true);
		expect(isActiveTraining(training('planning'))).toBe(true);
		expect(isActiveTraining(training('running'))).toBe(true);
	});
});

describe('toFinishedTraining', () => {
	it('refuses a training that is already over', () => {
		expect(() => toFinishedTraining(training('finished'), 'cancelled', 'cancelled', NOW)).toThrow(
			'The training is already finished',
		);
		expect(() => toFinishedTraining(training('cancelled'), 'finished', 'completed', NOW)).toThrow(
			'The training is already finished',
		);
	});

	it('closes the training with its reason and leaves it waiting to go up', () => {
		expect(toFinishedTraining(training('running'), 'finished', 'plateau', NOW)).toMatchObject({
			status: 'finished',
			finishedReason: 'plateau',
			finishedAt: NOW,
			updatedAt: NOW,
			pendingSince: NOW,
		});
	});
});

describe('resolveFinishReason', () => {
	it('refuses while a pass is still being played', () => {
		const cycles = [...completedCycles(TrainingPolicy.minCycles), cycleProgress(9, 3)];

		expect(() => resolveFinishReason(trainingProgress(cycles))).toThrow(
			'A cycle is still in progress',
		);
	});

	it('refuses before the training has run the passes it needs', () => {
		const cycles = completedCycles(TrainingPolicy.minCycles - 1);

		expect(() => resolveFinishReason(trainingProgress(cycles))).toThrow(
			'The training has not run enough cycles yet',
		);
	});

	it('does not count an empty pass as played', () => {
		const cycles = [...completedCycles(TrainingPolicy.minCycles), cycleProgress(9, 0, 0)];

		expect(() => resolveFinishReason(trainingProgress(cycles))).toThrow(
			'A cycle is still in progress',
		);
	});

	it('calls it completed while the passes still get faster', () => {
		const cycles = completedCycles(TrainingPolicy.minCycles);

		expect(resolveFinishReason(trainingProgress(cycles))).toBe('completed');
	});

	it('calls it a plateau when the progress says the passes stopped improving', () => {
		const cycles = completedCycles(TrainingPolicy.minCycles);

		expect(resolveFinishReason(trainingProgress(cycles, true))).toBe('plateau');
	});
});
