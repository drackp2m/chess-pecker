import {
	Component,
	DestroyRef,
	ElementRef,
	afterNextRender,
	afterRenderEffect,
	effect,
	inject,
	untracked,
	viewChild,
	viewChildren,
} from '@angular/core';

import type { PageTurn } from '@app/definition/page-turn.interface';
import { SECTIONS } from '@app/definition/section.constant';
import { SectionOutletDirective } from '@app/directive/section-outlet.directive';
import { SectionPageDirective } from '@app/directive/section-page.directive';
import { SectionDeckService } from '@app/service/section-deck.service';
import { PageLoadStore } from '@app/store/page-load.store';
import { TurnMotion } from '@app/util/turn-motion';
import { whenIdle } from '@app/util/when-idle';

@Component({
	selector: 'app-section-deck',
	templateUrl: './section-deck.component.html',
	styleUrl: './section-deck.component.scss',
	imports: [SectionOutletDirective, SectionPageDirective],
})
export class SectionDeckComponent {
	protected readonly sections = SECTIONS;

	protected readonly deck = inject(SectionDeckService);

	private readonly pageLoad = inject(PageLoadStore);
	private readonly destroyRef = inject(DestroyRef);
	private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

	private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');
	private readonly columns = viewChildren<ElementRef<HTMLElement>>('column');
	private readonly outlet = viewChild.required(SectionOutletDirective);

	private readonly turnMotion = new TurnMotion();

	private slide: Animation | undefined;
	private isPlaced = false;
	private isPreloading = false;

	constructor() {
		afterRenderEffect(() => {
			const turn = this.deck.turn();

			untracked(() => {
				this.play(turn);
			});
		});

		afterRenderEffect(() => {
			const index = this.deck.index();

			untracked(() => {
				this.moveTo(index);
			});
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

	private play(turn: PageTurn | null): void {
		if (null === turn) {
			this.turnMotion.stop();

			return;
		}

		const isForward = 'forward' === turn.direction;
		const page = this.outlet().element();
		const left: unknown = turn.left?.ref.location.nativeElement;
		const other = left instanceof HTMLElement ? left : undefined;
		const root = this.columns()[this.deck.index()]?.nativeElement;
		const over = isForward ? page : other;
		const under = (isForward ? other : page) ?? root;

		if (!this.isPlaced || undefined === over || undefined === under) {
			this.deck.finishTurn();

			return;
		}

		this.turnMotion.play({ over, under, isForward, timing: this.timing() }, () => {
			this.deck.finishTurn();
		});
	}

	private timing(): KeyframeAnimationOptions {
		const style = getComputedStyle(this.track().nativeElement);

		return {
			duration: Number.parseFloat(style.transitionDuration) * 1000,
			easing: style.getPropertyValue('--transition-easing').trim(),
		};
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

		this.slide = track.animate(
			[{ transform: `translateX(${distance.toString()}px)` }, { transform: 'none' }],
			this.timing(),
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
						target.scrollTop = 0;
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
