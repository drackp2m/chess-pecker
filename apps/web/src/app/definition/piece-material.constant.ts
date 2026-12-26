import { I18n } from '@app/i18n';

export type PieceMaterialId = 'flat' | 'satin';

export const PIECE_MATERIALS: readonly PieceMaterialId[] = ['flat', 'satin'];

export const DEFAULT_PIECE_MATERIAL: PieceMaterialId = 'flat';

export const PIECE_MATERIAL_LABEL = {
	flat: I18n.setting.MATERIAL_FLAT,
	satin: I18n.setting.MATERIAL_SATIN,
} as const satisfies Record<PieceMaterialId, string>;

export function normalizePieceMaterial(value: unknown): PieceMaterialId {
	return PIECE_MATERIALS.includes(value as PieceMaterialId)
		? (value as PieceMaterialId)
		: DEFAULT_PIECE_MATERIAL;
}
