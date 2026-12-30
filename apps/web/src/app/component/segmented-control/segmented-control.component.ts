import {
	Component,
	DestroyRef,
	ElementRef,
	afterRenderEffect,
	computed,
	contentChildren,
	effect,
	inject,
	input,
	signal,
	untracked,
} from '@angular/core';

import { SegmentDirective } from '@app/directive/segment/segment.directive';

interface SegmentMetrics {
	readonly offset: number;
	readonly width: number;
}

@Component({
	selector: 'app-segmented-control',
	templateUrl: './segmented-control.component.html',
	styleUrl: './segmented-control.component.scss',
	host: {
		role: 'radiogroup',
		'[attr.aria-label]': 'ariaLabel() ?? null',
		'[class.is-settled]': 'settled()',
		'[class.is-focused]': 'focused()',
		'[class.has-selection]': '-1 !== selectedIndex()',
		'[class.is-first]': '0 === selectedIndex()',
		'[class.is-last]': 'isLast()',
		'[style.--track-scroll]': 'trackScroll()',
		'[style.--marker-left]': 'markerLeft()',
		'[style.--marker-width]': 'markerWidth()',
		'[style.--marker-duration]': 'markerDuration()',
	},
})
export class SegmentedControlComponent {
	readonly ariaLabel = input<string>();

	protected readonly settled = signal(false);

	private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
	private readonly segments = contentChildren(SegmentDirective, { descendants: true });
	private readonly metrics = signal<readonly SegmentMetrics[]>([]);

	protected readonly selectedIndex = computed(() =>
		this.segments().findIndex((segment) => segment.checked()),
	);

	protected readonly isLast = computed(
		() => -1 !== this.selectedIndex() && this.segments().length - 1 === this.selectedIndex(),
	);

	private readonly scrollOffset = signal(0);

	protected readonly trackScroll = computed(() => `${this.scrollOffset().toString()}px`);

	protected readonly focused = computed(() => this.segments().some((segment) => segment.focused()));

	private readonly labels = computed(() => this.segments().map((segment) => segment.label()));

	private readonly selected = computed(() => this.metrics()[this.selectedIndex()]);

	private readonly isPlaced = computed(() => 0 < (this.selected()?.width ?? 0));

	protected readonly markerLeft = computed(() => `${(this.selected()?.offset ?? 0).toString()}px`);
	protected readonly markerWidth = computed(() => `${(this.selected()?.width ?? 0).toString()}px`);

	protected readonly markerDuration = computed(() => {
		const duration = this.segments()[this.selectedIndex()]?.duration();

		return undefined === duration ? null : `${duration.toString()}ms`;
	});

	private readonly observer = new ResizeObserver(() => {
		if (0 === this.resizing.length) {
			this.measure();
		}
	});

	private resizing: readonly Animation[] = [];

	constructor() {
		effect(() => {
			this.observer.disconnect();

			for (const element of this.elements()) {
				this.observer.observe(element);
			}
		});

		effect(() => {
			this.segments().forEach((segment, index) => {
				const offset = this.metrics()[index]?.offset ?? 0;

				segment.element()?.style.setProperty('--segment-offset', `${offset.toString()}px`);
			});
		});

		this.settleOncePlaced();

		afterRenderEffect(() => {
			this.labels();

			untracked(() => {
				this.resizeSegments();
			});
		});

		inject(DestroyRef).onDestroy(() => {
			this.observer.disconnect();
		});
	}

	protected onScroll(event: Event): void {
		if (event.currentTarget instanceof HTMLElement) {
			this.scrollOffset.set(event.currentTarget.scrollLeft);
		}
	}

	private settleOncePlaced(): void {
		effect((onCleanup) => {
			if (!this.isPlaced()) {
				this.settled.set(false);

				return;
			}

			let frame = requestAnimationFrame(() => {
				frame = requestAnimationFrame(() => {
					this.settled.set(true);
				});
			});

			onCleanup(() => {
				cancelAnimationFrame(frame);
			});
		});
	}

	private elements(): readonly HTMLElement[] {
		const elements: HTMLElement[] = [];

		for (const segment of this.segments()) {
			const element = segment.element();

			if (undefined !== element) {
				elements.push(element);
			}
		}

		return elements;
	}

	private readMetrics(): readonly SegmentMetrics[] {
		let offset = 0;

		return this.segments().map((segment) => {
			const width = toWidth(segment.element());
			const metrics = { offset, width };

			offset += width;

			return metrics;
		});
	}

	private resizeSegments(): void {
		if (!this.settled()) {
			this.measure();

			return;
		}

		const before = 0 === this.resizing.length ? this.metrics() : this.readMetrics();

		for (const animation of this.resizing) {
			animation.cancel();
		}

		this.resizing = [];
		this.measure();

		const after = this.metrics();
		const isSettled = after.every(({ width }, index) => width === before[index]?.width);

		if (before.length !== after.length || isSettled) {
			return;
		}

		this.animateSegments(before, after);
	}

	private animateSegments(
		before: readonly SegmentMetrics[],
		after: readonly SegmentMetrics[],
	): void {
		const style = getComputedStyle(this.elementRef.nativeElement);
		const duration = Number.parseFloat(style.transitionDuration) * 1000;
		const easing = style.getPropertyValue('--transition-easing').trim();

		if (0 === duration) {
			return;
		}

		this.resizing = this.elements().map((element, index) =>
			element.animate([toKeyframe(before[index]), toKeyframe(after[index])], { duration, easing }),
		);

		this.resizing[0]?.addEventListener('finish', () => {
			this.resizing = [];
			this.measure();
		});
	}

	private measure(): void {
		this.metrics.set(this.readMetrics());
	}
}

function toWidth(element: HTMLElement | undefined): number {
	const width = undefined === element ? 0 : Number.parseFloat(getComputedStyle(element).width);

	return Number.isNaN(width) ? 0 : width;
}

function toKeyframe({ offset, width }: SegmentMetrics = { offset: 0, width: 0 }): Keyframe {
	return {
		'--segment-offset': `${offset.toString()}px`,
		flex: `0 0 ${width.toString()}px`,
		minWidth: '0px',
	};
}
