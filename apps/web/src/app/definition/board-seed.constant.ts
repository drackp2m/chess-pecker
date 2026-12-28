import { I18n } from '@app/i18n';

export type BoardSeedMode = 'fixed' | 'game' | 'load';

export const BOARD_SEED_MODES: readonly BoardSeedMode[] = ['fixed', 'game', 'load'];

export const DEFAULT_BOARD_SEED_MODE: BoardSeedMode = 'fixed';

export const DEFAULT_BOARD_SEED = 1;

export const MAX_BOARD_SEED = 0x7fff_ffff;

export const BOARD_SEED_MODE_LABEL = {
	fixed: I18n.setting.BOARD_SEED_FIXED,
	game: I18n.setting.BOARD_SEED_GAME,
	load: I18n.setting.BOARD_SEED_LOAD,
} as const satisfies Record<BoardSeedMode, string>;

export function normalizeBoardSeedMode(value: unknown): BoardSeedMode {
	return BOARD_SEED_MODES.includes(value as BoardSeedMode)
		? (value as BoardSeedMode)
		: DEFAULT_BOARD_SEED_MODE;
}

export function normalizeBoardSeed(value: unknown): number {
	const isSeed =
		'number' === typeof value && Number.isInteger(value) && 0 <= value && MAX_BOARD_SEED >= value;

	return isSeed ? value : DEFAULT_BOARD_SEED;
}
