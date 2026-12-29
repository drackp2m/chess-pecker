export interface StageSize {
	readonly width: number;
	readonly height: number;
}

export type StageExtraPlace = 'inline' | 'row' | 'panel';

export interface StageLayout {
	readonly isSplit: boolean;
	readonly isDocked: boolean;
	readonly extraPlace: StageExtraPlace;
}

export const DEFAULT_STAGE_RESERVE = 240;

const SPLIT_SLACK = 288;
const DOCK_MIN_HEIGHT = 480;
const INLINE_MIN_WIDTH = 640;

export function stageLayout({ width, height }: StageSize, reserve: number): StageLayout {
	const isSplit = SPLIT_SLACK <= width - height;

	return {
		isSplit,
		isDocked: isSplit && DOCK_MIN_HEIGHT <= height,
		extraPlace: extraPlaceOf({ width, height }, isSplit, reserve),
	};
}

export function stageBoardSize(field: StageSize, taken: number): number {
	return Math.max(0, Math.floor(Math.min(field.width, field.height - taken)));
}

function extraPlaceOf(
	{ width, height }: StageSize,
	isSplit: boolean,
	reserve: number,
): StageExtraPlace {
	if (isSplit || reserve <= height - width) {
		return 'row';
	}

	return INLINE_MIN_WIDTH <= width ? 'inline' : 'panel';
}
