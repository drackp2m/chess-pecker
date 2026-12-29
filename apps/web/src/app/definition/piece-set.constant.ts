import { PIECE_SHAPE, PieceShape } from '@app/definition/chess-piece.constant';
import { I18n } from '@app/i18n';

export type PieceSetId = 'classic' | 'turned' | 'medieval' | 'bird';

export const PIECE_SETS: readonly PieceSetId[] = ['classic', 'turned', 'medieval', 'bird'];

export const DEFAULT_PIECE_SET: PieceSetId = 'classic';

export const PIECE_SET_LABEL = {
	classic: I18n.setting.PIECE_SET_CLASSIC,
	turned: I18n.setting.PIECE_SET_TURNED,
	medieval: I18n.setting.PIECE_SET_MEDIEVAL,
	bird: I18n.setting.PIECE_SET_BIRD,
} as const satisfies Record<PieceSetId, string>;

export const PIECE_SET_SHAPE: Readonly<Record<PieceSetId, () => Promise<PieceShape>>> = {
	classic: () => Promise.resolve(PIECE_SHAPE),
	turned: async () =>
		(await import('@app/definition/chess-piece-turned.constant')).TURNED_PIECE_SHAPE,
	medieval: async () =>
		(await import('@app/definition/chess-piece-medieval.constant')).MEDIEVAL_PIECE_SHAPE,
	bird: async () => (await import('@app/definition/chess-piece-bird.constant')).BIRD_PIECE_SHAPE,
};

export function normalizePieceSet(value: unknown): PieceSetId {
	return PIECE_SETS.includes(value as PieceSetId) ? (value as PieceSetId) : DEFAULT_PIECE_SET;
}
