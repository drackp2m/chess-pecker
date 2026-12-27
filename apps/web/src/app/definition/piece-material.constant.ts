import { I18n } from '@app/i18n';

export type PieceMaterialId = 'flat' | 'satin' | 'ivory';

export const PIECE_MATERIALS: readonly PieceMaterialId[] = ['flat', 'satin', 'ivory'];

export const DEFAULT_PIECE_MATERIAL: PieceMaterialId = 'flat';

export const PIECE_MATERIAL_LABEL = {
	flat: I18n.setting.MATERIAL_FLAT,
	satin: I18n.setting.MATERIAL_SATIN,
	ivory: I18n.setting.MATERIAL_IVORY,
} as const satisfies Record<PieceMaterialId, string>;

export function normalizePieceMaterial(value: unknown): PieceMaterialId {
	return PIECE_MATERIALS.includes(value as PieceMaterialId)
		? (value as PieceMaterialId)
		: DEFAULT_PIECE_MATERIAL;
}
