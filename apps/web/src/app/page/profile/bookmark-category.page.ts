import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import type { PuzzleBookmarkType } from '@chesspecker/api-definitions';

import { BoardTileComponent } from '@app/component/board-tile/board-tile.component';
import { NoticeComponent } from '@app/component/notice/notice.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import { PUZZLE_BOOKMARK_LABEL } from '@app/definition/puzzle-bookmark.type';
import { Puzzle } from '@app/definition/puzzle.type';
import type { ReturningPage } from '@app/definition/returning-page.interface';
import { I18n, provideI18nScope } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { BookmarkStore } from '@app/store/bookmark.store';
import { PageLoadStore } from '@app/store/page-load.store';
import { GetPuzzleUseCase } from '@app/use-case/get-puzzle.use-case';

@Component({
	templateUrl: './bookmark-category.page.html',
	imports: [SkeletonComponent, BoardTileComponent, NoticeComponent, I18nPipe],
	providers: [provideI18nScope('puzzle')],
})
export class BookmarkCategoryPage implements OnInit, ReturningPage {
	protected readonly I18n = I18n;

	readonly puzzles = signal<readonly Puzzle[]>([]);
	readonly isLoading = signal(true);
	readonly loadError = signal(false);

	private readonly bookmarks = inject(BookmarkStore);
	private readonly getPuzzleUseCase = inject(GetPuzzleUseCase);
	private readonly route = inject(ActivatedRoute);
	private readonly pageLoad = inject(PageLoadStore);
	private readonly type = this.route.snapshot.paramMap.get('type') ?? '';

	readonly categoryLabel = PUZZLE_BOOKMARK_LABEL[this.type as PuzzleBookmarkType];

	solveLink(id: string): string {
		return `/profile/bookmarks/${this.type}/solve/${id}`;
	}

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	onReturn(): void {
		void this.pageLoad.track(this.load());
	}

	private async load(): Promise<void> {
		try {
			await this.bookmarks.ready();
			const ids = this.bookmarks
				.bookmarkEntities()
				.filter((bookmark) => bookmark.type === this.type)
				.map((bookmark) => bookmark.lichessId);
			this.puzzles.set(await Promise.all(ids.map((id) => this.getPuzzleUseCase.execute(id))));
			this.loadError.set(false);
		} catch {
			this.loadError.set(true);
		} finally {
			this.isLoading.set(false);
		}
	}
}
