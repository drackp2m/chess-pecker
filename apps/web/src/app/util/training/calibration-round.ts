import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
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
	round: CalibrationRoundRow,
	attempts: readonly AttemptRow[],
): readonly string[] {
	const played = new Set(attempts.map((attempt) => attempt.position));

	return round.dealt.filter((_lichessId, position) => !played.has(position));
}
