import { describe, expect, it } from 'vitest';

import { BOARD_MATERIAL, BoardMaterial } from '@app/definition/board-material.constant';
import { boardShaderOf } from '@app/util/board-shader';

const MATERIALS = Object.values(BOARD_MATERIAL).filter(
	(material): material is BoardMaterial => undefined !== material,
);

function definitionsOf(source: string): readonly string[] {
	return [...source.matchAll(/^(?:float|vec3|uint|void|Knot|Thread|Ring) (\w+)\(/gm)].map(
		([, name]) => name ?? '',
	);
}

describe('boardShaderOf', () => {
	it('defines the texture of the light and the dark squares of every material', () => {
		for (const material of MATERIALS) {
			const names = definitionsOf(boardShaderOf(material));

			expect(names).toContain(`${material.light.texture.name}At`);
			expect(names).toContain(`${material.dark.texture.name}At`);
		}
	});

	it('defines nothing twice, even what two textures share', () => {
		for (const material of MATERIALS) {
			const names = definitionsOf(boardShaderOf(material));

			expect(new Set(names).size).toBe(names.length);
		}
	});
});
