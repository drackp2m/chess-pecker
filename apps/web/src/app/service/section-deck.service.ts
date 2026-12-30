import { Injectable, Type, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, UrlTree } from '@angular/router';

import { SECTION_PAGE } from '@app/definition/section-page.constant';
import { SECTIONS, SectionId } from '@app/definition/section.constant';
import { PageStackService } from '@app/service/page-stack.service';
import { backLinkOf } from '@app/util/back-link';
import { PageStop, pathOf, turnDirection } from '@app/util/page-stop';
import { SectionPlace, sectionPlace } from '@app/util/section-place';

type SectionPages = Readonly<Partial<Record<SectionId, Type<unknown>>>>;

@Injectable({
	providedIn: 'root',
})
export class SectionDeckService {
	private readonly router = inject(Router);
	private readonly stack = inject(PageStackService);

	private readonly place = signal<SectionPlace>({ index: 0, isRoot: false });
	private readonly loadedPages = signal<SectionPages>({});
	private readonly sliding = signal(false);

	readonly pages = this.loadedPages.asReadonly();
	readonly isSliding = this.sliding.asReadonly();
	readonly turn = this.stack.turn.asReadonly();
	readonly index = computed(() => this.place().index);
	readonly isRoot = computed(() => this.place().isRoot);
	readonly active = computed(() => (this.isRoot() ? SECTIONS[this.index()]?.id : undefined));

	readonly coveredColumns = computed<readonly number[]>(() => {
		const index = this.index();
		const turn = this.turn();
		const isOwnShown = this.isRoot() || (null !== turn && undefined === turn.left);
		const others = this.stack
			.kept()
			.map(({ column }) => column)
			.filter((column) => index !== column);

		return isOwnShown ? others : [index, ...others];
	});

	readonly links = computed<readonly (string | UrlTree)[]>(() =>
		SECTIONS.map(({ path }, index) => {
			const page =
				index === this.index()
					? undefined
					: this.stack.kept().findLast(({ column }) => index === column);

			return undefined === page ? `/${path}` : this.router.parseUrl(page.url);
		}),
	);

	private stop: PageStop = this.stopAt(this.router.url);

	constructor() {
		this.settleAt(this.router.url);

		this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
			if (event instanceof NavigationEnd) {
				this.arrive(event.urlAfterRedirects);
			}
		});
	}

	async load(section: SectionId): Promise<void> {
		if (undefined !== this.pages()[section]) {
			return;
		}

		const page = await SECTION_PAGE[section]();

		this.loadedPages.update((pages) => ({ ...pages, [section]: page }));
	}

	columnOf(url: UrlTree): number {
		const path = pathOf(this.router.serializeUrl(url));
		const page = this.stack.kept().findLast((kept) => path === pathOf(kept.url));

		return page?.column ?? sectionPlace(url).index;
	}

	settle(): void {
		this.sliding.set(false);
	}

	finishTurn(): void {
		this.stack.turn.set(null);
	}

	private arrive(url: string): void {
		const { left, returned } = this.stack.takeChange();
		const from = this.stop;
		const to = this.stopAt(url);
		const previous = this.index();

		this.settleAt(url, returned?.column);
		this.stop = to;
		this.stack.keepUnder(this.index(), to.back);

		const isAnimated = !prefersReducedMotion();
		const isSameColumn = previous === this.index();
		const hasTurned = undefined !== left || from.isRoot !== to.isRoot;

		if (!isSameColumn && isAnimated) {
			this.sliding.set(true);
		}

		this.stack.turn.set(
			isSameColumn && isAnimated && hasTurned
				? { direction: turnDirection(from, to, undefined !== returned), left }
				: null,
		);
	}

	private settleAt(url: string, column?: number): void {
		const { index, isRoot } = sectionPlace(this.router.parseUrl(url));

		this.place.update((place) => ({
			index: column ?? (-1 === index ? place.index : index),
			isRoot,
		}));
	}

	private stopAt(url: string): PageStop {
		return {
			path: pathOf(url),
			back: backLinkOf(this.router.routerState.snapshot.root),
			isRoot: sectionPlace(this.router.parseUrl(url)).isRoot,
		};
	}
}

function prefersReducedMotion(): boolean {
	return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
