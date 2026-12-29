import { Component, computed, inject, input, output } from '@angular/core';

import { BadgeComponent } from '@app/component/badge/badge.component';
import { BoardStageComponent } from '@app/component/board-stage/board-stage.component';
import { StageToggleComponent } from '@app/component/board-stage/stage-toggle.component';
import { BookmarkButtonComponent } from '@app/component/bookmark-button/bookmark-button.component';
import { ChessBoardComponent } from '@app/component/chess-board/chess-board.component';
import { MoveHistoryComponent } from '@app/component/move-history/move-history.component';
import { ShareButtonComponent } from '@app/component/share-button/share-button.component';
import { Stat, StatListComponent } from '@app/component/stat-list/stat-list.component';
import { DIFFICULTY_LABEL } from '@app/definition/puzzle-difficulty.constant';
import { ButtonDirective } from '@app/directive/button.directive';
import { StageExtraDirective } from '@app/directive/stage-extra.directive';
import { I18n } from '@app/i18n';
import { PuzzleStore } from '@app/page/puzzle/store/puzzle/puzzle.store';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { I18nService } from '@app/service/i18n.service';
import { puzzleDifficulty } from '@app/util/puzzle-difficulty';

/**
 * The solving view: board, line controls, free play, themes and scoresheet. Whoever hosts it
 * owns the exercise around it, and the two arrows at the ends of the row are theirs.
 */
@Component({
	selector: 'app-puzzle-solver',
	templateUrl: './puzzle-solver.component.html',
	styleUrl: './puzzle-solver.component.scss',
	imports: [
		BadgeComponent,
		BoardStageComponent,
		ChessBoardComponent,
		MoveHistoryComponent,
		BookmarkButtonComponent,
		ShareButtonComponent,
		StageToggleComponent,
		StatListComponent,
		ButtonDirective,
		StageExtraDirective,
		I18nPipe,
	],
})
export class PuzzleSolverComponent {
	protected readonly I18n = I18n;

	readonly store = inject(PuzzleStore);

	readonly previousLabel = input<string>(I18n.common.PREVIOUS);
	readonly nextLabel = input<string>(I18n.common.NEXT);
	readonly isPreviousDisabled = input(false);
	readonly isNextDisabled = input(false);
	readonly allowBookmarkWhileOpen = input(false);
	readonly allowShareWhileOpen = input(false);
	readonly attemptUuid = input<string>();

	readonly previous = output();
	readonly next = output();

	private readonly i18n = inject(I18nService);

	readonly stats = computed<readonly Stat[]>(() => {
		const puzzle = this.store.puzzle();

		if (undefined === puzzle) {
			return [];
		}

		const level = this.i18n.translate(DIFFICULTY_LABEL[puzzleDifficulty(puzzle.rating)]);

		return [
			{
				label: this.i18n.translate(I18n.common.EXERCISE),
				value: puzzle.id,
				detail: this.i18n.translate(I18n.common.DIFFICULTY, { level }),
			},
		];
	});
}
