import { I18n } from '@app/i18n';

export type BoardMaterialId =
	'flat' | 'wood' | 'marble' | 'granite' | 'slate' | 'linen' | 'parchment';

export type BoardTextureName =
	'maple' | 'sapele' | 'marble' | 'granite' | 'slate' | 'linen' | 'parchment';

export interface BoardTexture {
	readonly name: BoardTextureName;
	readonly src: string;
	readonly size: number;
	readonly shadows: readonly [from: number, to: number];
}

export interface SquareTint {
	readonly base: number;
	readonly shade: number;
	readonly accent: number;
}

export interface SquareFinish {
	readonly texture: BoardTexture;
	readonly angle: 0 | 90 | 'random';
	readonly strength: number;
	readonly lift?: number;
}

export interface BoardMaterial {
	readonly blend: 'multiply';
	readonly light: SquareFinish;
	readonly dark: SquareFinish;
}

export const BOARD_MATERIALS: readonly BoardMaterialId[] = [
	'flat',
	'wood',
	'marble',
	'granite',
	'slate',
	'linen',
	'parchment',
];

export const DEFAULT_BOARD_MATERIAL: BoardMaterialId = 'flat';

export const DEFAULT_PATTERN_WHOLE = false;

export const BOARD_MATERIAL_LABEL = {
	flat: I18n.setting.MATERIAL_FLAT,
	wood: I18n.setting.MATERIAL_WOOD,
	marble: I18n.setting.MATERIAL_MARBLE,
	granite: I18n.setting.MATERIAL_GRANITE,
	slate: I18n.setting.MATERIAL_SLATE,
	linen: I18n.setting.MATERIAL_LINEN,
	parchment: I18n.setting.MATERIAL_PARCHMENT,
} as const satisfies Record<BoardMaterialId, string>;

export const BOARD_TINT = {
	light: { base: 0.07, shade: 0.14, accent: 0.07 },
	dark: { base: 0.07, shade: 0.14, accent: 0.35 },
} as const satisfies Record<'light' | 'dark', SquareTint>;

export const CRACK_SHARE = {
	light: 0.65,
	black: { lightness: 0.43, share: 0.4 },
	colored: { lightness: 0.59, share: 0.25 },
} as const;

const TEXTURE = {
	maple: { name: 'maple', src: '/texture/maple.webp', size: 10, shadows: [0.03, 0.14] },
	sapele: { name: 'sapele', src: '/texture/sapele.webp', size: 10, shadows: [0.06, 0.37] },
	marble: { name: 'marble', src: '/texture/marble.webp', size: 10, shadows: [0.015, 0.07] },
	granite: { name: 'granite', src: '/texture/granite.webp', size: 10, shadows: [0.06, 0.22] },
	slate: { name: 'slate', src: '/texture/slate.webp', size: 10, shadows: [0.22, 0.42] },
	linen: { name: 'linen', src: '/texture/linen.webp', size: 10, shadows: [0.04, 0.19] },
	parchment: { name: 'parchment', src: '/texture/parchment.webp', size: 10, shadows: [0.04, 0.17] },
} as const satisfies Record<BoardTextureName, BoardTexture>;

export const BOARD_MATERIAL: Readonly<Record<BoardMaterialId, BoardMaterial | undefined>> = {
	flat: undefined,
	wood: {
		blend: 'multiply',
		light: { texture: TEXTURE.maple, angle: 90, strength: 0.75 },
		dark: { texture: TEXTURE.sapele, angle: 90, strength: 1 },
	},
	marble: {
		blend: 'multiply',
		light: { texture: TEXTURE.marble, angle: 'random', strength: 0.65 },
		dark: { texture: TEXTURE.marble, angle: 'random', strength: 0.85 },
	},
	granite: {
		blend: 'multiply',
		light: { texture: TEXTURE.granite, angle: 'random', strength: 0.5 },
		dark: { texture: TEXTURE.granite, angle: 'random', strength: 0.68 },
	},
	slate: {
		blend: 'multiply',
		light: { texture: TEXTURE.slate, angle: 0, strength: 0.5, lift: 0.11 },
		dark: { texture: TEXTURE.slate, angle: 0, strength: 0.75 },
	},
	linen: {
		blend: 'multiply',
		light: { texture: TEXTURE.linen, angle: 0, strength: 0.78 },
		dark: { texture: TEXTURE.linen, angle: 0, strength: 0.9 },
	},
	parchment: {
		blend: 'multiply',
		light: { texture: TEXTURE.parchment, angle: 'random', strength: 0.68 },
		dark: { texture: TEXTURE.parchment, angle: 'random', strength: 1 },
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
