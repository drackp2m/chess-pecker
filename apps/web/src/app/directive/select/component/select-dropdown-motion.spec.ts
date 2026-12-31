import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { SelectDropdownMotion } from '@app/directive/select/component/select-dropdown-motion';

class FakeTransition {
	readonly finished: Promise<void>;

	constructor(readonly transitionProperty: string) {
		this.finished = new Promise((resolve) => {
			this.finish = resolve;
		});
	}

	finish: () => void = () => undefined;
}

interface Stage {
	readonly motion: SelectDropdownMotion;
	readonly wrapper: HTMLElement;
	readonly panel: HTMLElement;
	readonly rows: readonly HTMLElement[];
	readonly animations: FakeTransition[];
}

const LIST_HEIGHT = 104;
const ROW_HEIGHT = 32;

function define(element: HTMLElement, values: Record<string, unknown>): void {
	for (const [name, value] of Object.entries(values)) {
		Object.defineProperty(element, name, { value, configurable: true });
	}
}

function stageWith(rowCount: number, panelHeight = LIST_HEIGHT): Stage {
	const wrapper = document.createElement('div');
	const panel = document.createElement('div');
	const scroller = document.createElement('div');
	const animations: FakeTransition[] = [];
	const rows = Array.from({ length: rowCount }, (_, index) => {
		const row = document.createElement('div');

		row.className = 'option';
		row.textContent = `Row ${index.toString()}`;
		define(row, { offsetTop: 4 + index * ROW_HEIGHT, offsetHeight: ROW_HEIGHT });

		return row;
	});

	panel.id = 'listbox';
	define(panel, { offsetHeight: panelHeight });
	define(scroller, { offsetHeight: LIST_HEIGHT });
	define(wrapper, { getAnimations: () => animations });
	scroller.append(...rows);
	panel.append(scroller);
	wrapper.append(panel);

	return {
		motion: new SelectDropdownMotion({
			wrapper: () => wrapper,
			panel: () => panel,
			scroller: () => scroller,
		}),
		wrapper,
		panel,
		rows,
		animations,
	};
}

function needsOf(rows: readonly HTMLElement[]): readonly string[] {
	return rows.map((row) => row.style.getPropertyValue('--need'));
}

describe('SelectDropdownMotion', () => {
	beforeEach(() => {
		vi.stubGlobal('CSSTransition', FakeTransition);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('tells the field how far the list reaches on its side', () => {
		const { motion, wrapper } = stageWith(3);

		motion.measure('above');

		expect(wrapper.style.getPropertyValue('--size-above')).toBe('104');
		expect(wrapper.style.getPropertyValue('--size-below')).toBe('');
	});

	it('asks for less room for the rows closest to the field', () => {
		const below = stageWith(3);
		const above = stageWith(3);

		below.motion.measure('below');
		above.motion.measure('above');

		expect(needsOf(below.rows)).toEqual(['36', '68', '100']);
		expect(needsOf(above.rows)).toEqual(['100', '68', '36']);
	});

	it('leaves alone the rows out of view', () => {
		const { motion, rows } = stageWith(6);

		motion.measure('below');

		expect(needsOf(rows).slice(4)).toEqual(['', '']);
	});

	it('leaves nothing behind when the list was not on screen', () => {
		const { motion, wrapper } = stageWith(3, 0);

		motion.leaveGhost();

		expect(wrapper.children).toHaveLength(1);
	});

	it('leaves a copy of the visible rows on the side it moves away from', () => {
		const { motion, wrapper, panel } = stageWith(6);

		motion.measure('above');
		motion.leaveGhost();

		const ghost = wrapper.firstElementChild;

		expect(ghost).not.toBe(panel);
		expect(ghost?.id).toBe('');
		expect(ghost?.querySelectorAll('.option')).toHaveLength(4);
	});

	it('leaves the marker on its option in the copy', () => {
		const { motion, wrapper, rows } = stageWith(6);
		const marker = document.createElement('div');

		marker.className = 'option-marker';
		rows[0]?.before(marker);
		define(rows[0]?.parentElement ?? marker, { scrollTop: 64 });
		motion.measure('above');
		motion.leaveGhost();

		const copy = wrapper.firstElementChild?.querySelector<HTMLElement>('.option-marker');

		expect(copy?.style.marginTop).toBe('-32px');
		expect(marker.style.marginTop).toBe('');
	});

	it('also gives its room to the message of an empty list', () => {
		const { motion, rows } = stageWith(1);
		const [message] = rows;

		message?.classList.replace('option', 'no-matches');
		motion.measure('below');

		expect(needsOf(rows)).toEqual(['36']);
	});

	it('removes the copy once the box has finished moving', async () => {
		const { motion, wrapper, panel, animations } = stageWith(3);
		const growth = new FakeTransition('--below');

		motion.measure('above');
		motion.leaveGhost();
		animations.push(growth);
		motion.measure('below');
		await Promise.resolve();

		expect(wrapper.children).toHaveLength(2);

		growth.finish();
		await vi.waitFor(() => {
			expect(wrapper.children).toHaveLength(1);
		});

		expect(wrapper.firstElementChild).toBe(panel);
	});

	it('waits only for the growth of the box', async () => {
		const { motion, animations } = stageWith(3);

		animations.push(new FakeTransition('--notch-open'));

		await expect(motion.whenGrown()).resolves.toBeUndefined();
	});
});
