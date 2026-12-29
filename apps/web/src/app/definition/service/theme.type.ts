import { I18n } from '@app/i18n';

export type Theme = 'light' | 'dark';

export type ThemeChoice = Theme | 'system';

export const THEME_STORAGE_KEY = 'theme';

export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

export const THEME_CHOICE_LABEL = {
	system: I18n.setting.APPEARANCE_SYSTEM,
	light: I18n.setting.APPEARANCE_LIGHT,
	dark: I18n.setting.APPEARANCE_DARK,
} as const satisfies Record<ThemeChoice, string>;
