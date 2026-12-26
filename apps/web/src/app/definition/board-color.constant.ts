import { I18n } from '@app/i18n';

export type BoardColorId = 'material' | 'brown' | 'green' | 'blue' | 'gray' | 'purple';

export const BOARD_COLORS: readonly BoardColorId[] = [
	'material',
	'brown',
	'green',
	'blue',
	'gray',
	'purple',
];

export const DEFAULT_BOARD_COLOR: BoardColorId = 'material';

export const BOARD_COLOR_LABEL = {
	material: I18n.setting.BOARD_COLOR_MATERIAL,
	brown: I18n.setting.BOARD_COLOR_BROWN,
	green: I18n.setting.BOARD_COLOR_GREEN,
	blue: I18n.setting.BOARD_COLOR_BLUE,
	gray: I18n.setting.BOARD_COLOR_GRAY,
	purple: I18n.setting.BOARD_COLOR_PURPLE,
} as const satisfies Record<BoardColorId, string>;

export function normalizeBoardColor(value: unknown): BoardColorId {
	return BOARD_COLORS.includes(value as BoardColorId)
		? (value as BoardColorId)
		: DEFAULT_BOARD_COLOR;
}
