import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	CalibrationPuzzleRow,
	CalibrationRoundRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';

export function assertCanOpenRound(
	training: TrainingRow | undefined,
	rounds: readonly CalibrationRoundRow[],
): void {
	if ('calibrating' !== training?.status) {
		throw new Error('The training is not calibrating');
	}

	if ('pending' === rounds.at(-1)?.outcome) {
		throw new Error('A calibration round is already in progress');
	}
}

export function listUnplayedDealt(
	dealt: readonly CalibrationPuzzleRow[],
	attempts: readonly AttemptRow[],
): readonly CalibrationPuzzleRow[] {
	const played = new Set(attempts.map((attempt) => attempt.lichessId));

	return dealt.filter((row) => !played.has(row.lichessId));
}
