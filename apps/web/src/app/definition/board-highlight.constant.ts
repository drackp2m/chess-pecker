import { I18n } from '@app/i18n';

export type MoveHighlightId = 'yellow' | 'green' | 'blue';

export type MistakeHighlightId = 'red' | 'fuchsia' | 'violet';

export type HighlightId = MoveHighlightId | MistakeHighlightId;

export type BoardMark = 'move' | 'mistake' | 'check';

export interface Lch {
	readonly lightness: number;
	readonly chroma: number;
	readonly hue: number;
}

export interface HighlightTint {
	readonly light: Omit<Lch, 'lightness'>;
	readonly dark: Omit<Lch, 'lightness'>;
}

export interface HighlightShade {
	readonly light: { readonly shift: number; readonly minChroma: number };
	readonly dark: { readonly shift: number; readonly minLightness: number };
}

export interface BoardHighlights {
	readonly move: MoveHighlightId;
	readonly mistake: MistakeHighlightId;
}

export const HIGHLIGHT_KINDS = ['move', 'mistake'] as const satisfies readonly BoardMark[];

export const MOVE_HIGHLIGHTS: readonly MoveHighlightId[] = ['yellow', 'green', 'blue'];

export const MISTAKE_HIGHLIGHTS: readonly MistakeHighlightId[] = ['red', 'fuchsia', 'violet'];

export const DEFAULT_HIGHLIGHT_SHOWN = true;

export const DEFAULT_MOVE_HIGHLIGHT: MoveHighlightId = 'yellow';

export const DEFAULT_MISTAKE_HIGHLIGHT: MistakeHighlightId = 'red';

export const MIN_HIGHLIGHT_DISTANCE = 0.078;

export const MIN_HIGHLIGHT_GAP = 0.18;

export const CLASHING_MISTAKE: Readonly<Partial<Record<MoveHighlightId, MistakeHighlightId>>> = {
	green: 'red',
	blue: 'violet',
};

export const HIGHLIGHT_LABEL = {
	yellow: I18n.setting.HIGHLIGHT_YELLOW,
	green: I18n.setting.HIGHLIGHT_GREEN,
	blue: I18n.setting.HIGHLIGHT_BLUE,
	red: I18n.setting.HIGHLIGHT_RED,
	fuchsia: I18n.setting.HIGHLIGHT_FUCHSIA,
	violet: I18n.setting.HIGHLIGHT_VIOLET,
} as const satisfies Record<HighlightId, string>;

export const HIGHLIGHT_TINT: Readonly<Record<HighlightId, HighlightTint>> = {
	yellow: { light: { chroma: 0.1, hue: 98 }, dark: { chroma: 0.14, hue: 88 } },
	green: { light: { chroma: 0.1, hue: 147 }, dark: { chroma: 0.14, hue: 147 } },
	blue: { light: { chroma: 0.12, hue: 238 }, dark: { chroma: 0.14, hue: 248 } },
	red: { light: { chroma: 0.125, hue: 22 }, dark: { chroma: 0.17, hue: 27 } },
	fuchsia: { light: { chroma: 0.125, hue: 350 }, dark: { chroma: 0.17, hue: 353 } },
	violet: { light: { chroma: 0.125, hue: 305 }, dark: { chroma: 0.17, hue: 303 } },
};

const MOVE_SHADE: HighlightShade = {
	light: { shift: -0.03, minChroma: 0 },
	dark: { shift: 0.04, minLightness: 0 },
};

const MISTAKE_SHADE: HighlightShade = {
	light: { shift: -0.06, minChroma: 0.06 },
	dark: { shift: 0.02, minLightness: 0.51 },
};

export const HIGHLIGHT_SHADE: Readonly<Record<HighlightId, HighlightShade>> = {
	yellow: MOVE_SHADE,
	green: MOVE_SHADE,
	blue: MOVE_SHADE,
	red: MISTAKE_SHADE,
	fuchsia: MISTAKE_SHADE,
	violet: MISTAKE_SHADE,
};

export function normalizeHighlightShown(value: unknown): boolean {
	return 'boolean' === typeof value ? value : DEFAULT_HIGHLIGHT_SHOWN;
}

export function normalizeMoveHighlight(value: unknown): MoveHighlightId {
	return MOVE_HIGHLIGHTS.includes(value as MoveHighlightId)
		? (value as MoveHighlightId)
		: DEFAULT_MOVE_HIGHLIGHT;
}

export function normalizeMistakeHighlight(value: unknown): MistakeHighlightId {
	return MISTAKE_HIGHLIGHTS.includes(value as MistakeHighlightId)
		? (value as MistakeHighlightId)
		: DEFAULT_MISTAKE_HIGHLIGHT;
}
