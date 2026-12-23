import type { ListPage } from '@chesspecker/api-definitions';
import { describe, expect, it, vi } from 'vitest';

import { FeedItem, PageFeed } from '@app/util/page-feed';

function item(uuid: string): FeedItem {
	return { uuid, createdAt: '2026-12-01T09:00:00.000Z' };
}

function pageOf(items: readonly FeedItem[], hasMore = false): Promise<ListPage<FeedItem>> {
	return Promise.resolve({ items, hasMore });
}

describe('PageFeed', () => {
	describe('loadMore', () => {
		it('asks once while a page is on its way', async () => {
			const fetch = vi.fn(() => pageOf([item('one')]));
			const feed = new PageFeed(fetch);

			await Promise.all([feed.loadMore(), feed.loadMore()]);

			expect(fetch).toHaveBeenCalledTimes(1);
			expect(feed.items()).toStrictEqual([item('one')]);
		});

		it('keeps what it had when a page fails, and can ask for it again', async () => {
			const fetch = vi.fn((_last: FeedItem | undefined) => pageOf([item('one')], true));
			const feed = new PageFeed(fetch);

			await feed.loadMore();
			fetch.mockImplementationOnce(() => Promise.reject(new Error('down')));

			await expect(feed.loadMore()).rejects.toThrow('down');
			expect(feed.items()).toStrictEqual([item('one')]);
			expect(feed.hasMore()).toBe(true);
			expect(feed.isLoading()).toBe(false);
		});

		it('adds each page after the last item of the one before', async () => {
			const fetch = vi
				.fn((_last: FeedItem | undefined) => pageOf([item('two')]))
				.mockImplementationOnce(() => pageOf([item('one')], true));
			const feed = new PageFeed(fetch);

			await feed.loadMore();
			await feed.loadMore();

			expect(fetch.mock.calls).toStrictEqual([[undefined], [item('one')]]);
			expect(feed.items()).toStrictEqual([item('one'), item('two')]);
			expect(feed.hasMore()).toBe(false);
		});
	});

	describe('remove', () => {
		it('takes the item out and goes on after the last one left', async () => {
			const fetch = vi
				.fn((_last: FeedItem | undefined) => pageOf([item('three')]))
				.mockImplementationOnce(() => pageOf([item('one'), item('two')], true));
			const feed = new PageFeed(fetch);

			await feed.loadMore();
			feed.remove('two');
			await feed.loadMore();

			expect(fetch).toHaveBeenLastCalledWith(item('one'));
			expect(feed.items()).toStrictEqual([item('one'), item('three')]);
		});
	});

	describe('cursorAfter', () => {
		it('starts from the newest without a last item', () => {
			expect(PageFeed.cursorAfter(undefined)).toStrictEqual({});
		});

		it('goes on from the last item', () => {
			expect(PageFeed.cursorAfter(item('one'))).toStrictEqual({
				before: '2026-12-01T09:00:00.000Z',
				beforeUuid: 'one',
			});
		});
	});
});
