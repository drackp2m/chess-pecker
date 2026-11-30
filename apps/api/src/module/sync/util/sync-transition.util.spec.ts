import { CalibrationRoundOutcome } from '../../training/definition/calibration-round-outcome.enum';
import { TrainingCycleStatus } from '../../training/definition/training-cycle-status.enum';
import { TrainingStatus } from '../../training/definition/training-status.enum';

import { CYCLE_STEPS, ROUND_STEPS, TRAINING_STEPS, syncTransition } from './sync-transition.util';

describe('syncTransition', () => {
	describe('a training', () => {
		it.each(Object.values(TrainingStatus))('stays where it is when %s arrives again', (status) => {
			expect(syncTransition(TRAINING_STEPS, status, status)).toBe('still');
		});

		it.each([
			[TrainingStatus.Finished, TrainingStatus.Cancelled],
			[TrainingStatus.Cancelled, TrainingStatus.Finished],
		])('clashes when it ended as %s and arrives as %s', (stored, incoming) => {
			expect(syncTransition(TRAINING_STEPS, stored, incoming)).toBe('clash');
		});

		it.each([
			[TrainingStatus.Calibrating, TrainingStatus.Planning],
			[TrainingStatus.Planning, TrainingStatus.Running],
			[TrainingStatus.Calibrating, TrainingStatus.Running],
			[TrainingStatus.Running, TrainingStatus.Finished],
			[TrainingStatus.Calibrating, TrainingStatus.Cancelled],
			[TrainingStatus.Planning, TrainingStatus.Cancelled],
			[TrainingStatus.Running, TrainingStatus.Cancelled],
		])('moves forward from %s to %s', (stored, incoming) => {
			expect(syncTransition(TRAINING_STEPS, stored, incoming)).toBe('forward');
		});

		it.each([
			[TrainingStatus.Planning, TrainingStatus.Calibrating],
			[TrainingStatus.Running, TrainingStatus.Planning],
			[TrainingStatus.Finished, TrainingStatus.Running],
			[TrainingStatus.Cancelled, TrainingStatus.Calibrating],
		])('does not move back from %s to %s', (stored, incoming) => {
			expect(syncTransition(TRAINING_STEPS, stored, incoming)).toBe('still');
		});
	});

	describe('a calibration round', () => {
		it.each(Object.values(CalibrationRoundOutcome))(
			'stays where it is when %s arrives again',
			(outcome) => {
				expect(syncTransition(ROUND_STEPS, outcome, outcome)).toBe('still');
			},
		);

		it.each([
			[CalibrationRoundOutcome.Raise, CalibrationRoundOutcome.Lower],
			[CalibrationRoundOutcome.Lower, CalibrationRoundOutcome.Accept],
			[CalibrationRoundOutcome.Accept, CalibrationRoundOutcome.Raise],
		])('clashes when it decided %s and arrives as %s', (stored, incoming) => {
			expect(syncTransition(ROUND_STEPS, stored, incoming)).toBe('clash');
		});

		it.each([
			CalibrationRoundOutcome.Raise,
			CalibrationRoundOutcome.Lower,
			CalibrationRoundOutcome.Accept,
		])('moves forward from pending to %s', (outcome) => {
			expect(syncTransition(ROUND_STEPS, CalibrationRoundOutcome.Pending, outcome)).toBe('forward');
		});

		it('does not move a decided round back to pending', () => {
			expect(
				syncTransition(
					ROUND_STEPS,
					CalibrationRoundOutcome.Accept,
					CalibrationRoundOutcome.Pending,
				),
			).toBe('still');
		});
	});

	describe('a cycle', () => {
		it.each(Object.values(TrainingCycleStatus))(
			'stays where it is when %s arrives again',
			(status) => {
				expect(syncTransition(CYCLE_STEPS, status, status)).toBe('still');
			},
		);

		it.each([
			[TrainingCycleStatus.Finished, TrainingCycleStatus.Cancelled],
			[TrainingCycleStatus.Cancelled, TrainingCycleStatus.Finished],
		])('clashes when it ended as %s and arrives as %s', (stored, incoming) => {
			expect(syncTransition(CYCLE_STEPS, stored, incoming)).toBe('clash');
		});

		it.each([TrainingCycleStatus.Finished, TrainingCycleStatus.Cancelled])(
			'moves forward from running to %s',
			(status) => {
				expect(syncTransition(CYCLE_STEPS, TrainingCycleStatus.Running, status)).toBe('forward');
			},
		);

		it.each([TrainingCycleStatus.Finished, TrainingCycleStatus.Cancelled])(
			'does not reopen a cycle that ended as %s',
			(status) => {
				expect(syncTransition(CYCLE_STEPS, status, TrainingCycleStatus.Running)).toBe('still');
			},
		);
	});
});
