import { PuzzleDifficulty } from '@app/definition/puzzle.type';
import { I18n } from '@app/i18n';

export const DIFFICULTY_LABEL = {
	easy: I18n.common.DIFFICULTY_EASY,
	medium: I18n.common.DIFFICULTY_MEDIUM,
	hard: I18n.common.DIFFICULTY_HARD,
} as const satisfies Record<PuzzleDifficulty, string>;
