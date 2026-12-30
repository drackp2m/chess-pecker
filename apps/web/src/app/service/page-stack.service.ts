import { Injectable, signal } from '@angular/core';
import {
	ActivatedRoute,
	ActivatedRouteSnapshot,
	DetachedRouteHandle,
	destroyDetachedRouteHandle,
} from '@angular/router';

import type { LeftPage, PageTurn, StackedPage } from '@app/definition/page-turn.interface';
import { pageUrl, pathOf } from '@app/util/page-stop';

export interface PageChange {
	readonly left: StackedPage | undefined;
	readonly returned: StackedPage | undefined;
}

const NO_CHANGE: PageChange = { left: undefined, returned: undefined };

@Injectable({
	providedIn: 'root',
})
export class PageStackService {
	private readonly keptPages = signal<readonly StackedPage[]>([]);

	readonly kept = this.keptPages.asReadonly();
	readonly turn = signal<PageTurn | null>(null);

	private readonly live = new Set<StackedPage>();

	private opened: ActivatedRoute | undefined;
	private leaving: LeftPage | undefined;
	private change = NO_CHANGE;

	livePages(): readonly StackedPage[] {
		return [...this.live];
	}

	isOpen(route: ActivatedRouteSnapshot): boolean {
		return route === this.opened?.snapshot;
	}

	open(route: ActivatedRoute): void {
		this.opened = route;
	}

	leave(page: LeftPage): void {
		this.opened = undefined;
		this.leaving = page;
	}

	store(handle: DetachedRouteHandle): void {
		if (undefined === this.leaving) {
			return;
		}

		const page: StackedPage = { ...this.leaving, handle };

		this.leaving = undefined;
		this.live.add(page);
		this.keptPages.update((pages) => [...pages, page]);
		this.change = { ...this.change, left: page };
	}

	find(route: ActivatedRouteSnapshot): StackedPage | undefined {
		if (0 === this.live.size) {
			return undefined;
		}

		const url = pageUrl(route);

		return this.livePages().findLast(
			(page) => url === page.url && route.routeConfig === page.routeConfig,
		);
	}

	giveBack(route: ActivatedRouteSnapshot): void {
		const page = this.find(route);

		if (undefined !== page) {
			this.live.delete(page);
			this.keptPages.update((pages) => pages.filter((other) => page !== other));
			this.change = { ...this.change, returned: page };
		}
	}

	takeChange(): PageChange {
		const change = this.change;

		this.change = NO_CHANGE;

		return change;
	}

	keepUnder(column: number, back: string | null): void {
		this.keptPages.update((pages) => {
			const own = pages.filter((page) => column === page.column);
			const top = own.findLastIndex(({ url }) => back === pathOf(url));

			return [...pages.filter((page) => column !== page.column), ...own.slice(0, top + 1)];
		});
	}

	keepColumn(column: number): void {
		if (this.keptPages().some((page) => column !== page.column)) {
			this.keptPages.update((pages) => pages.filter((page) => column === page.column));
		}
	}

	destroy(page: StackedPage): void {
		this.live.delete(page);
		destroyDetachedRouteHandle(page.handle);
	}

	clear(): void {
		for (const page of this.live) {
			this.destroy(page);
		}

		this.opened = undefined;
		this.leaving = undefined;
		this.change = NO_CHANGE;
		this.keptPages.set([]);
		this.turn.set(null);
	}
}
