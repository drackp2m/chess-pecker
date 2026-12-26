import { I18n } from '@app/i18n';

export type BoardMaterialId = 'flat' | 'wood' | 'marble' | 'granite';

export interface BoardTexture {
	readonly src: string;
	readonly size: number;
}

export interface SquareFinish {
	readonly angle: 0 | 90 | 'random';
	readonly strength: number;
}

export interface BoardMaterial {
	readonly texture: BoardTexture;
	readonly blend: 'multiply' | 'overlay';
	readonly light: SquareFinish;
	readonly dark: SquareFinish;
}

export const BOARD_MATERIALS: readonly BoardMaterialId[] = ['flat', 'wood', 'marble', 'granite'];

export const DEFAULT_BOARD_MATERIAL: BoardMaterialId = 'flat';

export const DEFAULT_BOARD_SEED = 1;

export const DEFAULT_PATTERN_WHOLE = false;

export const BOARD_MATERIAL_LABEL = {
	flat: I18n.setting.MATERIAL_FLAT,
	wood: I18n.setting.MATERIAL_WOOD,
	marble: I18n.setting.MATERIAL_MARBLE,
	granite: I18n.setting.MATERIAL_GRANITE,
} as const satisfies Record<BoardMaterialId, string>;

export const BOARD_MATERIAL: Readonly<Record<BoardMaterialId, BoardMaterial | undefined>> = {
	flat: undefined,
	wood: {
		texture: { src: '/texture/wood.webp', size: 10 },
		blend: 'multiply',
		light: { angle: 0, strength: 0.5 },
		dark: { angle: 90, strength: 1 },
	},
	marble: {
		texture: { src: '/texture/marble.webp', size: 10 },
		blend: 'multiply',
		light: { angle: 'random', strength: 1 },
		dark: { angle: 'random', strength: 1 },
	},
	granite: {
		texture: { src: '/texture/granite.webp', size: 10 },
		blend: 'multiply',
		light: { angle: 'random', strength: 0.9 },
		dark: { angle: 'random', strength: 0.85 },
	},
};

export function normalizeBoardMaterial(value: unknown): BoardMaterialId {
	return BOARD_MATERIALS.includes(value as BoardMaterialId)
		? (value as BoardMaterialId)
		: DEFAULT_BOARD_MATERIAL;
}

export function normalizePatternWhole(value: unknown): boolean {
	return 'boolean' === typeof value ? value : DEFAULT_PATTERN_WHOLE;
}
