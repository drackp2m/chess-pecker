import { signal } from '@angular/core';
import type { ListPage, NewestPageRequest } from '@chesspecker/api-definitions';

export interface FeedItem {
	readonly uuid: string;
	readonly createdAt: string;
}

export class PageFeed<T extends FeedItem> {
	private readonly loaded = signal<readonly T[]>([]);
	private readonly isMoreLeft = signal(false);
	private readonly isBusy = signal(false);

	readonly items = this.loaded.asReadonly();
	readonly hasMore = this.isMoreLeft.asReadonly();
	readonly isLoading = this.isBusy.asReadonly();

	constructor(private readonly fetch: (last: T | undefined) => Promise<ListPage<T>>) {}

	async loadMore(): Promise<void> {
		if (this.isBusy()) {
			return;
		}

		this.isBusy.set(true);

		try {
			const { items, hasMore } = await this.fetch(this.loaded().at(-1));

			this.loaded.update((loaded) => [...loaded, ...items]);
			this.isMoreLeft.set(hasMore);
		} finally {
			this.isBusy.set(false);
		}
	}

	remove(uuid: string): void {
		this.loaded.update((loaded) => loaded.filter((item) => uuid !== item.uuid));
	}

	static cursorAfter(last: FeedItem | undefined): NewestPageRequest {
		return undefined === last ? {} : { before: last.createdAt, beforeUuid: last.uuid };
	}
}
