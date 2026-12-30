import { describe, expect, it } from 'vitest';

import { captureScroll } from '@app/util/scroll-snapshot';

describe('captureScroll', () => {
	it('puts back the scroll of the page and of what scrolls inside it', () => {
		const page = document.createElement('div');
		const list = document.createElement('div');

		page.append(list);
		page.scrollTop = 120;
		list.scrollLeft = 40;

		const restore = captureScroll(page);

		page.scrollTop = 0;
		list.scrollLeft = 0;
		restore();

		expect(page.scrollTop).toBe(120);
		expect(list.scrollLeft).toBe(40);
	});
});
