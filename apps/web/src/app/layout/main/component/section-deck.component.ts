import { NgComponentOutlet } from '@angular/common';
import {
	Component,
	DestroyRef,
	ElementRef,
	afterNextRender,
	afterRenderEffect,
	computed,
	effect,
	inject,
	untracked,
	viewChild,
	viewChildren,
} from '@angular/core';

import { SECTIONS } from '@app/definition/section.constant';
import { SectionOutletDirective } from '@app/directive/section-outlet.directive';
import { SectionDeckService } from '@app/service/section-deck.service';
import { PageLoadStore } from '@app/store/page-load.store';
import { whenIdle } from '@app/util/when-idle';

@Component({
	selector: 'app-section-deck',
	templateUrl: './section-deck.component.html',
	styleUrl: './section-deck.component.scss',
	imports: [NgComponentOutlet, SectionOutletDirective],
})
export class SectionDeckComponent {
	protected readonly sections = SECTIONS;

	protected readonly deck = inject(SectionDeckService);

	private readonly pageLoad = inject(PageLoadStore);
	private readonly destroyRef = inject(DestroyRef);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

	private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
	private readonly columns = viewChildren<ElementRef<HTMLElement>>('column');

	protected readonly covered = computed(() => [
		...(this.deck.isRoot() ? [] : [this.deck.index()]),
		...this.deck.leavingColumns(),
	]);

	private slide: Animation | undefined;
	private isPlaced = false;
	private isPreloading = false;

	constructor() {
		afterRenderEffect(() => {
			const index = this.deck.index();

			untracked(() => {
				this.moveTo(index);
			});
		});

		afterRenderEffect(() => {
			for (const index of this.covered()) {
				rewind(this.columns()[index]?.nativeElement);
			}
		});

		effect(() => {
			if (this.pageLoad.isReady() && !this.isPreloading) {
				this.isPreloading = true;
				void this.preload();
			}
		});

		afterNextRender(() => {
			this.rewindHiddenColumns();
		});
	}

	private moveTo(index: number): void {
		const track = this.track().nativeElement;
		const start = track.getBoundingClientRect().left;

		this.slide?.cancel();
		track.style.setProperty('--section', index.toString());

		const distance = start - track.getBoundingClientRect().left;

		if (!this.isPlaced || !this.deck.isSliding() || 0 === distance) {
			this.isPlaced = true;
			this.deck.settle();

			return;
		}

		const style = getComputedStyle(track);

		this.slide = track.animate(
			[{ transform: `translateX(${distance.toString()}px)` }, { transform: 'none' }],
			{
				duration: Number.parseFloat(style.transitionDuration) * 1000,
				easing: style.getPropertyValue('--transition-easing').trim(),
			},
		);

		this.slide.addEventListener('finish', () => {
			this.deck.settle();
		});
	}

	private rewindHiddenColumns(): void {
		if ('undefined' === typeof IntersectionObserver) {
			return;
		}

		const observer = new IntersectionObserver(
			(entries) => {
				for (const { isIntersecting, target } of entries) {
					if (!isIntersecting) {
						rewind(target);
					}
				}
			},
			{ root: this.host.nativeElement, rootMargin: '0px -1px' },
		);

		for (const column of this.columns()) {
			observer.observe(column.nativeElement);
		}

		this.destroyRef.onDestroy(() => {
			observer.disconnect();
		});
	}

	private async preload(): Promise<void> {
		for (const { id } of SECTIONS) {
			await whenIdle();

			if (this.destroyRef.destroyed) {
				return;
			}

			await this.deck.load(id).catch((error: unknown) => {
				console.error(`Could not prepare the \`${id}\` section`, error);
			});
		}
	}
}

function rewind(column: Element | undefined): void {
	if (undefined !== column) {
		column.scrollTop = 0;
	}
}
