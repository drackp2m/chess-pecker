import { Injectable, Type, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';

import { SECTION_PAGE } from '@app/definition/section-page.constant';
import { SECTIONS, SectionId } from '@app/definition/section.constant';
import { SectionPlace, sectionPlace } from '@app/util/section-place';

type SectionPages = Readonly<Partial<Record<SectionId, Type<unknown>>>>;

@Injectable({
	providedIn: 'root',
})
export class SectionDeckService {
	private readonly router = inject(Router);

	private readonly place = signal<SectionPlace>({ index: 0, isRoot: false });
	private readonly loadedPages = signal<SectionPages>({});
	private readonly sliding = signal(false);

	readonly pages = this.loadedPages.asReadonly();
	readonly isSliding = this.sliding.asReadonly();
	readonly index = computed(() => this.place().index);
	readonly isRoot = computed(() => this.place().isRoot);
	readonly active = computed(() => (this.isRoot() ? SECTIONS[this.index()]?.id : undefined));

	readonly leavingColumns = signal<readonly number[]>([]);

	constructor() {
		this.moveTo(this.router.url);

		this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
			if (event instanceof NavigationEnd) {
				this.moveTo(event.urlAfterRedirects);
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

	isLeavingColumn(): boolean {
		const url = this.router.currentNavigation()?.finalUrl;

		return undefined !== url && this.slidesTo(sectionPlace(url).index);
	}

	settle(): void {
		this.sliding.set(false);
	}

	private moveTo(url: string): void {
		const { index, isRoot } = sectionPlace(this.router.parseUrl(url));

		if (this.slidesTo(index)) {
			this.sliding.set(true);
		}

		this.place.update((place) => ({ index: -1 === index ? place.index : index, isRoot }));
	}

	private slidesTo(index: number): boolean {
		return (
			-1 !== index &&
			this.index() !== index &&
			!window.matchMedia('(prefers-reduced-motion: reduce)').matches
		);
	}
}
