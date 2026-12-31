export type DropdownSide = 'above' | 'below';

export interface SelectDropdownElements {
	readonly wrapper: () => HTMLElement | undefined;
	readonly panel: () => HTMLElement | undefined;
	readonly scroller: () => HTMLElement | undefined;
}

const GROWTH_PROPERTIES = new Set(['--above', '--below']);
const NEED_PROPERTY = '--need';
const EDGE_ROOM = 4;
const ROW_SELECTOR = '.option, .no-matches';

export class SelectDropdownMotion {
	private side: DropdownSide = 'below';
	private marked: HTMLElement[] = [];
	private ghost: HTMLElement | undefined;

	constructor(private readonly elements: SelectDropdownElements) {}

	measure(side: DropdownSide): void {
		const panel = this.elements.panel();
		const scroller = this.elements.scroller();
		const height = scroller?.offsetHeight ?? 0;

		if (undefined === panel || undefined === scroller || 0 === height) {
			return;
		}

		const hasTurned = side !== this.side;
		const size = height + verticalPadding(panel);

		this.side = side;
		this.elements.wrapper()?.style.setProperty(`--size-${side}`, size.toString());
		this.markRows(scroller);

		if (hasTurned) {
			this.dismissGhost();
		}
	}

	leaveGhost(): void {
		const panel = this.elements.panel();
		const scroller = this.elements.scroller();

		if (undefined === panel || undefined === scroller || 0 === panel.offsetHeight) {
			return;
		}

		this.markRows(scroller);
		this.ghost?.remove();
		this.ghost = this.cloneList(panel, scroller);
	}

	async whenGrown(): Promise<void> {
		const growing = (this.elements.wrapper()?.getAnimations() ?? []).filter(
			(animation) =>
				animation instanceof CSSTransition && GROWTH_PROPERTIES.has(animation.transitionProperty),
		);

		await Promise.allSettled(growing.map(({ finished }) => finished));
	}

	private dismissGhost(): void {
		const { ghost } = this;

		this.ghost = undefined;

		if (undefined !== ghost) {
			void this.whenGrown().then(() => {
				ghost.remove();
			});
		}
	}

	private markRows(scroller: HTMLElement): void {
		const { offsetHeight: height, scrollTop } = scroller;
		const visible = Array.from(scroller.querySelectorAll<HTMLElement>(ROW_SELECTOR), (row) => {
			const top = row.offsetTop - scrollTop;
			const bottom = top + row.offsetHeight;
			const need = 'above' === this.side ? height - top : bottom;

			return { row, need: Math.min(need, height - EDGE_ROOM), isShown: 0 < bottom && top < height };
		}).filter(({ isShown }) => isShown);

		for (const row of this.marked) {
			row.style.removeProperty(NEED_PROPERTY);
		}

		for (const { row, need } of visible) {
			row.style.setProperty(NEED_PROPERTY, need.toString());
		}

		this.marked = visible.map(({ row }) => row);
	}

	private cloneList(panel: HTMLElement, scroller: HTMLElement): HTMLElement {
		const ghost = panel.cloneNode(false) as HTMLElement;
		const list = scroller.cloneNode(false) as HTMLElement;
		const marker = scroller.querySelector<HTMLElement>('.option-marker');
		const listTop = scroller.querySelector<HTMLElement>(ROW_SELECTOR)?.offsetTop ?? 0;
		const firstTop = (this.marked[0]?.offsetTop ?? listTop) - listTop;

		ghost.removeAttribute('id');
		ghost.inert = true;
		list.style.height = `${scroller.offsetHeight.toString()}px`;

		if (null !== marker) {
			const markerCopy = marker.cloneNode(true) as HTMLElement;

			markerCopy.style.marginTop = `${(-firstTop).toString()}px`;
			list.append(markerCopy);
		}

		list.append(...this.marked.map((row) => row.cloneNode(true)));
		ghost.append(list);
		panel.before(ghost);
		list.scrollTop = scroller.scrollTop - firstTop;

		return ghost;
	}
}

function verticalPadding(element: HTMLElement): number {
	const { paddingTop, paddingBottom } = getComputedStyle(element);

	return pixels(paddingTop) + pixels(paddingBottom);
}

function pixels(length: string): number {
	const value = parseFloat(length);

	return Number.isNaN(value) ? 0 : value;
}
