import { BoardMaterial, BoardTextureName } from '@app/definition/board-material.constant';
import { BOARD_SHADER_HEAD, BOARD_SHADER_MAIN } from '@app/definition/shader/board.shader';
import { LINEN_SHADER, PARCHMENT_SHADER } from '@app/definition/shader/cloth.shader';
import { NOISE_SHADER } from '@app/definition/shader/noise.shader';
import { GRANITE_SHADER, MARBLE_SHADER, SLATE_SHADER } from '@app/definition/shader/stone.shader';
import { KNOT_SHADER, MAPLE_SHADER, SAPELE_SHADER } from '@app/definition/shader/wood.shader';

const TEXTURE_SHADER: Readonly<Record<BoardTextureName, readonly string[]>> = {
	maple: [KNOT_SHADER, MAPLE_SHADER],
	sapele: [KNOT_SHADER, SAPELE_SHADER],
	marble: [MARBLE_SHADER],
	granite: [GRANITE_SHADER],
	slate: [SLATE_SHADER],
	linen: [LINEN_SHADER],
	parchment: [PARCHMENT_SHADER],
};

export function boardShaderOf({ light, dark }: BoardMaterial): string {
	const names = [light.texture.name, dark.texture.name];
	const parts = new Set(names.flatMap((name) => TEXTURE_SHADER[name]));

	return [
		BOARD_SHADER_HEAD,
		NOISE_SHADER,
		...parts,
		aliasOf('lightAt', light.texture.name),
		aliasOf('darkAt', dark.texture.name),
		BOARD_SHADER_MAIN,
	].join('');
}

function aliasOf(alias: string, name: BoardTextureName): string {
	return `\nvec3 ${alias}(vec2 spot) {\n\treturn ${name}At(spot);\n}\n`;
}
