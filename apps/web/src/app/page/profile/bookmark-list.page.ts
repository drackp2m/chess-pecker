import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

import { NoticeComponent } from '@app/component/notice/notice.component';
import { PuzzleDifficultyComponent } from '@app/component/puzzle-difficulty/puzzle-difficulty.component';
import { PuzzleSolverComponent } from '@app/component/puzzle-solver/puzzle-solver.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import { StageStatusComponent } from '@app/component/stage-status/stage-status.component';
import { BOARD_PRESENTER } from '@app/definition/board-presenter.interface';
import { I18n, provideI18nScope } from '@app/i18n';
import { puzzleHeadline, puzzleTone } from '@app/page/puzzle/store/puzzle/headline';
import { PuzzleStore } from '@app/page/puzzle/store/puzzle/puzzle.store';
import { PuzzleLibraryStore } from '@app/page/puzzle/store/puzzle-library/puzzle-library.store';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { BookmarkStore } from '@app/store/bookmark.store';
import { PageLoadStore } from '@app/store/page-load.store';
import { GetPuzzleUseCase } from '@app/use-case/get-puzzle.use-case';

@Component({
	templateUrl: './bookmark-list.page.html',
	imports: [
		SkeletonComponent,
		NoticeComponent,
		PuzzleDifficultyComponent,
		PuzzleSolverComponent,
		StageStatusComponent,
		I18nPipe,
	],
	providers: [
		provideI18nScope('puzzle'),
		PuzzleLibraryStore,
		PuzzleStore,
		{ provide: BOARD_PRESENTER, useExisting: PuzzleStore },
	],
})
export class BookmarkListPage implements OnInit {
	protected readonly I18n = I18n;

	readonly store = inject(PuzzleStore);
	readonly isLoading = signal(true);
	readonly loadError = signal(false);
	readonly headline = computed(() => puzzleHeadline(this.store));
	readonly tone = computed(() => puzzleTone(this.store.outcome()));
	readonly counter = computed(() => {
		const total = this.store.library.puzzles().length;

		return 0 === total
			? ''
			: `${(this.store.library.index() + 1).toString()} / ${total.toString()}`;
	});

	private readonly route = inject(ActivatedRoute);
	private readonly bookmarks = inject(BookmarkStore);
	private readonly getPuzzleUseCase = inject(GetPuzzleUseCase);
	private readonly pageLoad = inject(PageLoadStore);

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	private async load(): Promise<void> {
		const type = this.route.snapshot.paramMap.get('type');

		try {
			await this.bookmarks.ready();

			const ids = this.bookmarks
				.bookmarkEntities()
				.filter((bookmark) => bookmark.type === type)
				.map((bookmark) => bookmark.lichessId);
			const exercises = await Promise.all(ids.map((id) => this.getPuzzleUseCase.execute(id)));

			this.store.setPuzzles(exercises);
			const selected = this.route.snapshot.paramMap.get('id');
			const index = exercises.findIndex((puzzle) => puzzle.id === selected);

			if (0 <= index) {
				this.store.selectPuzzle(index);
			}
		} catch {
			this.loadError.set(true);
		} finally {
			this.isLoading.set(false);
		}
	}
}
