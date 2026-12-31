import { describe, expect, it, vi } from 'vitest';

import { SelectDropdownScroller } from '@app/directive/select/component/select-dropdown-scroller';

function scrollerAt(scrollTop: number): HTMLElement {
	const scroller = document.createElement('div');
	const row = document.createElement('div');

	row.className = 'option';
	vi.spyOn(row, 'getBoundingClientRect').mockReturnValue({ height: 32 } as DOMRect);
	scroller.append(row);
	scroller.scrollTop = scrollTop;

	return scroller;
}

function driftOf(scroller: HTMLElement): string {
	return scroller.style.getPropertyValue('--adrift');
}

describe('SelectDropdownScroller', () => {
	it('hides the neighbouring rows while the list rests on a row', () => {
		const scroller = scrollerAt(64);

		new SelectDropdownScroller(() => scroller).trackDrift();

		expect(driftOf(scroller)).toBe('0');
	});

	it('shows them as soon as the list moves between rows', () => {
		const scroller = scrollerAt(64);

		new SelectDropdownScroller(() => scroller).trackDrift();
		scroller.scrollTop = 80;
		scroller.dispatchEvent(new Event('scroll'));

		expect(driftOf(scroller)).toBe('1');
	});

	it('hides them again once the list settles', () => {
		const scroller = scrollerAt(80);

		new SelectDropdownScroller(() => scroller).trackDrift();
		scroller.scrollTop = 96;
		scroller.dispatchEvent(new Event('scroll'));

		expect(driftOf(scroller)).toBe('0');
	});
});
