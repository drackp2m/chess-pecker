import { describe, expect, it } from 'vitest';

import { SelectOptionMarker } from '@app/directive/select/component/select-option-marker';

interface Stage {
	readonly optionMarker: SelectOptionMarker;
	readonly marker: HTMLElement;
	readonly rows: readonly HTMLElement[];
	readonly animations: unknown[];
}

const LIST_HEIGHT = 104;
const ROW_HEIGHT = 32;

function define(element: HTMLElement, values: Record<string, unknown>): void {
	for (const [name, value] of Object.entries(values)) {
		Object.defineProperty(element, name, { value, configurable: true });
	}
}

function stageWith(rowCount: number): Stage {
	const scroller = document.createElement('div');
	const marker = document.createElement('div');
	const animations: unknown[] = [];
	const rows = Array.from({ length: rowCount }, (_, index) => {
		const row = document.createElement('div');

		row.className = 'option';
		define(row, { offsetTop: 4 + index * ROW_HEIGHT, offsetHeight: ROW_HEIGHT });

		return row;
	});

	define(scroller, { clientHeight: LIST_HEIGHT });
	define(marker, { getAnimations: () => animations });
	scroller.append(marker, ...rows);
	document.body.replaceChildren(scroller);

	return {
		optionMarker: new SelectOptionMarker({
			scroller: () => scroller,
			marker: () => marker,
		}),
		marker,
		rows,
		animations,
	};
}

function highlight(rows: readonly HTMLElement[], index: number): void {
	rows.forEach((row, rowIndex) => row.classList.toggle('highlighted', rowIndex === index));
}

describe('SelectOptionMarker', () => {
	it('hides while no option is highlighted', () => {
		const { optionMarker, marker } = stageWith(3);

		optionMarker.place();

		expect(marker.hidden).toBe(true);
	});

	it('appears on the highlighted option without travelling', () => {
		const { optionMarker, marker, rows } = stageWith(3);

		highlight(rows, 1);
		optionMarker.place();

		expect(marker.hidden).toBe(false);
		expect(marker.style.getPropertyValue('--marker-top')).toBe('36px');
		expect(marker.style.getPropertyValue('--marker-height')).toBe('32px');
		expect(marker.classList).not.toContain('travelling');
	});

	it('fades together with its option', () => {
		const { optionMarker, marker, rows } = stageWith(3);

		rows[1]?.style.setProperty('--need', '68');
		highlight(rows, 1);
		optionMarker.place();

		expect(marker.style.getPropertyValue('--need')).toBe('68');
	});

	it('travels from the previous option to the new one', () => {
		const { optionMarker, marker, rows } = stageWith(3);

		highlight(rows, 0);
		optionMarker.place();
		highlight(rows, 2);
		optionMarker.place();

		expect(marker.style.getPropertyValue('--marker-top')).toBe('68px');
		expect(marker.classList).toContain('travelling');
	});

	it('jumps when the new option is further than the list shows', () => {
		const { optionMarker, marker, rows } = stageWith(9);

		highlight(rows, 0);
		optionMarker.place();
		highlight(rows, 8);
		optionMarker.place();

		expect(marker.classList).not.toContain('travelling');
	});

	it('jumps when a search has moved the previous option', () => {
		const { optionMarker, marker, rows } = stageWith(3);

		highlight(rows, 2);
		optionMarker.place();
		rows[2]?.remove();
		highlight(rows, 1);
		optionMarker.place();

		expect(marker.classList).not.toContain('travelling');
	});

	it('jumps to the first option it marks after being forgotten', () => {
		const { optionMarker, marker, rows } = stageWith(3);

		highlight(rows, 0);
		optionMarker.place();
		optionMarker.forget();
		highlight(rows, 1);
		optionMarker.place();

		expect(marker.classList).not.toContain('travelling');
	});

	it('keeps travelling only while it is on its way', () => {
		const { optionMarker, marker, rows, animations } = stageWith(3);

		highlight(rows, 0);
		optionMarker.place();
		highlight(rows, 1);
		optionMarker.place();
		animations.push({});
		optionMarker.place();

		expect(marker.classList).toContain('travelling');

		animations.pop();
		optionMarker.place();

		expect(marker.classList).not.toContain('travelling');
	});
});
