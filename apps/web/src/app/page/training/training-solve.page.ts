import { NgTemplateOutlet } from '@angular/common';
import {
	Component,
	HostListener,
	OnDestroy,
	OnInit,
	computed,
	effect,
	inject,
} from '@angular/core';
import { Router } from '@angular/router';

import { NoticeComponent } from '@app/component/notice/notice.component';
import { PuzzleDifficultyComponent } from '@app/component/puzzle-difficulty/puzzle-difficulty.component';
import { PuzzleSolverComponent } from '@app/component/puzzle-solver/puzzle-solver.component';
import { StageStatusComponent } from '@app/component/stage-status/stage-status.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { puzzleTone } from '@app/page/puzzle/store/puzzle/headline';
import { PuzzleStore } from '@app/page/puzzle/store/puzzle/puzzle.store';
import { TrainingReviewStore } from '@app/page/training/store/training-review.store';
import { TrainingRunStore } from '@app/page/training/store/training-run.store';
import { TrainingSolveSession } from '@app/page/training/store/training-solve-session';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { PageLoadStore } from '@app/store/page-load.store';
import { SolvedAttempt } from '@app/use-case/list-training-history.use-case';

@Component({
	templateUrl: './training-solve.page.html',
	imports: [
		NgTemplateOutlet,
		NoticeComponent,
		PuzzleDifficultyComponent,
		PuzzleSolverComponent,
		StageStatusComponent,
		I18nPipe,
	],
})
export class TrainingSolvePage implements OnInit, OnDestroy {
	protected readonly I18n = I18n;

	readonly run = inject(TrainingRunStore);
	readonly board = inject(PuzzleStore);
	readonly review = inject(TrainingReviewStore);
	readonly session = inject(TrainingSolveSession);

	readonly headline = computed(() => this.describe());

	readonly tone = computed(() => puzzleTone(this.board.result()));

	readonly nextLabel = computed(() => {
		if (this.run.isSolvedElsewhere()) {
			return I18n.training.NEXT_EXERCISE;
		}

		if (this.review.isReviewing()) {
			return this.review.hasNext() ? I18n.training.NEXT_EXERCISE : I18n.training.RESUME_EXERCISE;
		}

		return !this.run.hasNext() && this.run.hasNextRound()
			? I18n.training.NEXT_ROUND
			: I18n.training.NEXT_EXERCISE;
	});

	readonly isNextDisabled = computed(
		() =>
			!this.review.isReviewing() &&
			!this.run.isSolvedElsewhere() &&
			(this.run.isBusy() || (!this.run.hasNext() && !this.run.hasNextRound())),
	);

	/**
	 * Said out loud as soon as the miss is in, which is where the note is sealed, so playing
	 * on leaves no doubt about what will be recorded.
	 */
	readonly practiceNotice = computed(() => {
		if (!this.board.isPractice()) {
			return null;
		}

		return 'calibration' === this.run.mode()
			? I18n.training.PRACTICE_NOTICE_CALIBRATION
			: I18n.training.PRACTICE_NOTICE_CYCLE;
	});

	readonly label = computed<TranslationRef>(() => {
		const reviewed = this.review.reviewed();
		const round = this.run.round();

		if (null !== round) {
			return this.describeRound(round.index, round.rating, reviewed);
		}

		const position = null === reviewed ? this.cyclePosition() : reviewed.position;

		return null === position
			? i18nRef(I18n.training.CYCLE_LABEL)
			: i18nRef(I18n.training.CYCLE_LABEL_POSITION, { position });
	});

	private readonly router = inject(Router);
	private readonly pageLoad = inject(PageLoadStore);

	constructor() {
		// The calibration is over the moment a band is accepted, and what it was for is the
		// set and the pace, which are asked for back on the training page.
		effect(() => {
			if (this.run.isCalibrated()) {
				void this.router.navigate(['/training']);
			}
		});
	}

	/** A backgrounded tab must not inflate the exercise's recorded duration. */
	@HostListener('document:visibilitychange')
	onVisibilityChange(): void {
		if (document.hidden) {
			this.session.pause();
		} else {
			this.session.resume();
		}
	}

	/**
	 * The partner of `visibilitychange` and the last thing a page is guaranteed on
	 * mobile, where `beforeunload` often never fires at all.
	 */
	@HostListener('window:pagehide')
	onPageHide(): void {
		this.session.pause();
	}

	ngOnInit(): void {
		this.review.leave();
		void this.pageLoad.track(this.session.open());
	}

	ngOnDestroy(): void {
		this.session.close();
	}

	previous(): void {
		const entry = this.review.previous();

		if (null !== entry) {
			this.session.showSolved(entry);
		}
	}

	next(): void {
		if (this.run.isSolvedElsewhere()) {
			void this.session.restart();

			return;
		}

		if (this.review.isReviewing()) {
			const entry = this.review.forward();

			if (null === entry) {
				this.session.leaveSolved();
			} else {
				this.session.showSolved(entry);
			}

			return;
		}

		if (this.run.hasNext()) {
			this.run.advance();

			return;
		}

		void this.run.openNextRound();
	}

	private describe(): string {
		if (this.board.isFreePlay()) {
			return I18n.common.FREE_PLAY_HEADLINE;
		}

		if (!this.board.isOpen()) {
			return this.describeClosed();
		}

		switch (this.board.outcome()) {
			case 'idle':
				return I18n.training.LOADING_EXERCISE;
			case 'opening':
			case 'replying':
				return I18n.common.OPPONENT_MOVING;
			case 'failed':
				return I18n.training.NOPE;
			case 'solving':
				return this.describeSolving();
			case 'solved':
				return I18n.training.RECORDING_ATTEMPT;
		}
	}

	/** The exercise is over, so this only says how it ended. */
	private describeClosed(): string {
		if ('revealed' === this.board.closure()) {
			return this.board.isRevealing() ? I18n.training.GAVE_UP_WATCHING : I18n.training.GAVE_UP_LINE;
		}

		return 'failed' === this.board.result() ? I18n.training.FOUND_AFTER_MISS : I18n.training.SOLVED;
	}

	/**
	 * The note is sealed on the first try, so a miss is said out loud straight away —
	 * but the exercise goes on until the line is found or handed over.
	 */
	private describeSolving(): string {
		// ToDo => why "is Practice" is true when make a mistake?
		if (this.board.isPractice()) {
			return I18n.training.MISSED_RETRY;
		}

		return 'white' === this.board.playerColor()
			? I18n.common.FIND_MOVE_WHITE
			: I18n.common.FIND_MOVE_BLACK;
	}

	private cyclePosition(): number | null {
		const ordinal = this.run.current()?.ordinal;

		return null === ordinal || undefined === ordinal ? null : ordinal + 1;
	}

	private describeRound(
		round: number,
		rating: number,
		reviewed: SolvedAttempt | null,
	): TranslationRef {
		const position = null === reviewed ? this.run.roundPosition() : reviewed.position;
		const total = null === reviewed ? this.run.roundTotal() : reviewed.total;

		return null === position || null === total
			? i18nRef(I18n.training.CALIBRATION_LABEL, { round, rating })
			: i18nRef(I18n.training.CALIBRATION_LABEL_PROGRESS, { round, rating, position, total });
	}
}
