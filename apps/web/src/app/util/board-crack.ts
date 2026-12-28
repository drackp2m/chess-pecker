import { CRACK_SHARE } from '@app/definition/board-material.constant';
import { labOfColor } from '@app/util/oklab';

export function crackUniform(squareColor: string): Float32Array {
	const { light, black, colored } = CRACK_SHARE;
	const lightness = labOfColor(squareColor)?.lightness ?? colored.lightness;
	const reach = (lightness - black.lightness) / (colored.lightness - black.lightness);
	const step = Math.min(1, Math.max(0, reach));

	return new Float32Array([light, black.share + step * (colored.share - black.share)]);
}
