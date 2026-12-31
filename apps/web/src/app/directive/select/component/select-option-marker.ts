export interface SelectOptionMarkerElements {
	readonly scroller: () => HTMLElement | undefined;
	readonly marker: () => HTMLElement | undefined;
}

const TRAVELLING_CLASS = 'travelling';
const NEED_PROPERTY = '--need';

export class SelectOptionMarker {
	private row: HTMLElement | undefined;
	private top = 0;

	constructor(private readonly elements: SelectOptionMarkerElements) {}

	forget(): void {
		this.row = undefined;
	}

	place(): void {
		const scroller = this.elements.scroller();
		const marker = this.elements.marker();

		if (undefined === scroller || undefined === marker) {
			return;
		}

		const row = scroller.querySelector<HTMLElement>('.option.highlighted') ?? undefined;

		marker.hidden = undefined === row;

		if (undefined === row) {
			this.row = undefined;

			return;
		}

		this.moveTo(row, marker, scroller);
		marker.style.setProperty(NEED_PROPERTY, row.style.getPropertyValue(NEED_PROPERTY));
	}

	private moveTo(row: HTMLElement, marker: HTMLElement, scroller: HTMLElement): void {
		const { offsetTop: top, offsetHeight: height } = row;

		if (row === this.row && top === this.top) {
			marker.classList.toggle(TRAVELLING_CLASS, 0 < marker.getAnimations().length);

			return;
		}

		const isListStill = true === this.row?.isConnected && this.row.offsetTop === this.top;
		const isNear = Math.abs(top - this.top) <= scroller.clientHeight;

		marker.classList.toggle(TRAVELLING_CLASS, isListStill && isNear);
		marker.style.setProperty('--marker-top', `${top.toString()}px`);
		marker.style.setProperty('--marker-height', `${height.toString()}px`);

		this.row = row;
		this.top = top;
	}
}
