const SETTLED_MARGIN = 1;
const DRIFT_REACH = 6;

/**
 * Scroll behaviour of the dropdown, working against the live DOM rows and relying on the
 * mandatory scroll snap to settle every movement on a row boundary.
 */
export class SelectDropdownScroller {
	constructor(private readonly getScroller: () => HTMLElement | undefined) {}

	trackDrift(): void {
		this.getScroller()?.addEventListener('scroll', this.applyDrift, { passive: true });
		this.applyDrift();
	}

	applyRowHeight(rowIndex: number): void {
		const scroller = this.getScroller();

		if (undefined === scroller || 0 > rowIndex) {
			return;
		}

		const option = scroller.querySelectorAll<HTMLElement>('.option')[rowIndex];

		if (undefined === option) {
			return;
		}

		const height = option.getBoundingClientRect().height;

		scroller.style.setProperty('--option-height', `${height.toString()}px`);
	}

	/**
	 * Opening centres the list on the highlighted option — the selection, or the type-ahead
	 * match when a keystroke opened it — or starts at the top when there is none.
	 */
	centerHighlighted(): void {
		const scroller = this.getScroller();

		if (undefined === scroller) {
			return;
		}

		const target =
			scroller.querySelector<HTMLElement>('.option.highlighted') ??
			scroller.querySelector<HTMLElement>('.option.selected');

		if (null === target) {
			scroller.scrollTop = 0;

			return;
		}

		scroller.scrollTop = this.centeredScrollTop(scroller, target);
	}

	/**
	 * Brings the highlighted row into view after a type-ahead jump —
	 * centered, but only when it isn't already fully visible.
	 */
	ensureHighlightVisible(highlightedIndex: number | null): void {
		const scroller = this.getScroller();

		if (undefined === scroller || null === highlightedIndex) {
			return;
		}

		const option = scroller.querySelectorAll<HTMLElement>('.option')[highlightedIndex];

		if (undefined === option) {
			return;
		}

		const { top, bottom } = this.rowArea(scroller);
		const isAbove = option.offsetTop < scroller.scrollTop + top;
		const isBelow = option.offsetTop + option.offsetHeight > scroller.scrollTop + bottom;

		if (isAbove || isBelow) {
			scroller.scrollTop = this.centeredScrollTop(scroller, option);
		}
	}

	/**
	 * Keeps two rows of lookahead while arrowing: the scroll only moves once fewer than two
	 * remain visible ahead, and then only enough to reveal one.
	 */
	followHighlight(highlightedIndex: number | null, direction: 1 | -1): void {
		const scroller = this.getScroller();

		if (undefined === scroller || null === highlightedIndex) {
			return;
		}

		const options = scroller.querySelectorAll<HTMLElement>('.option');
		const lookaheadIndex = Math.min(
			Math.max(highlightedIndex + 2 * direction, 0),
			options.length - 1,
		);
		const lookahead = options[lookaheadIndex];

		if (undefined === lookahead) {
			return;
		}

		const { top, bottom } = this.rowArea(scroller);

		if (1 === direction) {
			const lookaheadBottom = lookahead.offsetTop + lookahead.offsetHeight;

			if (lookaheadBottom > scroller.scrollTop + bottom) {
				scroller.scrollTop = lookaheadBottom - bottom;
			}
		} else if (lookahead.offsetTop < scroller.scrollTop + top) {
			scroller.scrollTop = lookahead.offsetTop - top;
		}
	}

	private readonly applyDrift = (): void => {
		const scroller = this.getScroller();
		const row = scroller?.querySelector('.option');
		const rowHeight = row?.getBoundingClientRect().height ?? 0;

		if (undefined === scroller || 0 === rowHeight) {
			return;
		}

		const settled = Math.round(scroller.scrollTop / rowHeight) * rowHeight;
		const drift = Math.abs(scroller.scrollTop - settled) - SETTLED_MARGIN;
		const adrift = Math.min(Math.max(drift / DRIFT_REACH, 0), 1);

		scroller.style.setProperty('--adrift', adrift.toString());
	};

	private centeredScrollTop(scroller: HTMLElement, option: HTMLElement): number {
		const { top, bottom } = this.rowArea(scroller);

		return option.offsetTop - (top + bottom - option.offsetHeight) / 2;
	}

	private rowArea(scroller: HTMLElement): { top: number; bottom: number } {
		const { paddingTop, paddingBottom } = getComputedStyle(scroller);

		return {
			top: parseFloat(paddingTop),
			bottom: scroller.clientHeight - parseFloat(paddingBottom),
		};
	}
}
