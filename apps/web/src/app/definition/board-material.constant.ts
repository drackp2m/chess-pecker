import { I18n } from '@app/i18n';

export type BoardMaterialId =
	'flat' | 'wood' | 'marble' | 'granite' | 'slate' | 'linen' | 'parchment';

export type BoardTextureName =
	'maple' | 'sapele' | 'marble' | 'granite' | 'slate' | 'linen' | 'parchment';

export interface BoardTexture {
	readonly name: BoardTextureName;
	readonly src: string;
	readonly size: number;
}

export interface SquareFinish {
	readonly texture: BoardTexture;
	readonly angle: 0 | 90 | 'random';
	readonly strength: number;
	readonly tint: number;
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

const TEXTURE = {
	maple: { name: 'maple', src: '/texture/maple.webp', size: 10 },
	sapele: { name: 'sapele', src: '/texture/sapele.webp', size: 10 },
	marble: { name: 'marble', src: '/texture/marble.webp', size: 10 },
	granite: { name: 'granite', src: '/texture/granite.webp', size: 10 },
	slate: { name: 'slate', src: '/texture/slate.webp', size: 10 },
	linen: { name: 'linen', src: '/texture/linen.webp', size: 10 },
	parchment: { name: 'parchment', src: '/texture/parchment.webp', size: 10 },
} as const satisfies Record<BoardTextureName, BoardTexture>;

export const BOARD_MATERIAL: Readonly<Record<BoardMaterialId, BoardMaterial | undefined>> = {
	flat: undefined,
	wood: {
		blend: 'multiply',
		light: { texture: TEXTURE.maple, angle: 90, strength: 0.75, tint: 0.7 },
		dark: { texture: TEXTURE.sapele, angle: 90, strength: 1, tint: 0.7 },
	},
	marble: {
		blend: 'multiply',
		light: { texture: TEXTURE.marble, angle: 'random', strength: 0.65, tint: 2 },
		dark: { texture: TEXTURE.marble, angle: 'random', strength: 0.85, tint: 2 },
	},
	granite: {
		blend: 'multiply',
		light: { texture: TEXTURE.granite, angle: 'random', strength: 0.5, tint: 0.5 },
		dark: { texture: TEXTURE.granite, angle: 'random', strength: 0.68, tint: 1 },
	},
	slate: {
		blend: 'multiply',
		light: { texture: TEXTURE.slate, angle: 0, strength: 0.5, tint: 0.3 },
		dark: { texture: TEXTURE.slate, angle: 0, strength: 0.75, tint: 1 },
	},
	linen: {
		blend: 'multiply',
		light: { texture: TEXTURE.linen, angle: 0, strength: 0.78, tint: 1 },
		dark: { texture: TEXTURE.linen, angle: 0, strength: 0.9, tint: 1 },
	},
	parchment: {
		blend: 'multiply',
		light: { texture: TEXTURE.parchment, angle: 'random', strength: 0.68, tint: 1 },
		dark: { texture: TEXTURE.parchment, angle: 'random', strength: 1, tint: 1 },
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
