import { describe, expect, it } from 'vitest';

import { CRACK_SHARE } from '@app/definition/board-material.constant';
import { crackUniform } from '@app/util/board-crack';

describe('crackUniform', () => {
	it('softens the cracks less on squares close to black', () => {
		expect(crackUniform('rgb(69, 69, 70)')[1]).toBeCloseTo(CRACK_SHARE.black.share);
		expect(crackUniform('rgb(108, 144, 178)')[1]).toBeCloseTo(CRACK_SHARE.colored.share);
	});

	it('leaves the light squares alone, whatever the colour of the dark ones', () => {
		for (const color of ['', 'rgb(69, 69, 70)', 'rgb(108, 144, 178)']) {
			expect(crackUniform(color)[0]).toBeCloseTo(CRACK_SHARE.light);
		}
	});
});
