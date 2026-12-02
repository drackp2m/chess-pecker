import { DrawReason } from '@app/definition/chess.type';
import { I18n } from '@app/i18n';

export const DRAW_HEADLINE = {
	'insufficient-material': I18n.common.DRAWN_BY_INSUFFICIENT_MATERIAL,
	'fifty-move': I18n.common.DRAWN_BY_FIFTY_MOVES,
	'threefold-repetition': I18n.common.DRAWN_BY_THREEFOLD_REPETITION,
} as const satisfies Record<DrawReason, string>;
