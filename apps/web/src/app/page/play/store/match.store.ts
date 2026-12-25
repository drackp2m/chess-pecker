import { DestroyRef, Injectable, inject } from '@angular/core';
import {
	ChessBoard,
	ChessEvent,
	ChessMove,
	ChessNotation,
	ChessPosition,
	ChessRecord,
	PromotionPieceType,
	Square,
} from '@chesspecker/chess';
import { patchState, signalStore, withState } from '@ngrx/signals';

import { BoardPresenter } from '@app/definition/board-presenter.interface';
import { MatchSnapshot } from '@app/definition/match.type';
import { ANNOUNCE_DELAY, THINK_DELAY, scaleForSpeed } from '@app/definition/move-speed.type';
import { I18n, i18nRef } from '@app/i18n';
import { MATCH_OPPONENT, OpponentTurn } from '@app/page/play/service/match-opponent';
import { PositionAnalysisService } from '@app/page/play/service/position-analysis.service';
import { withMatchComputed } from '@app/page/play/store/match-computed';
import {
	EventWrite,
	exploreFurther,
	isNextEvent,
	isSameRecord,
	openExploration,
	playRecord,
} from '@app/page/play/store/match-record';
import {
	MatchStoreProps,
	buildInitialState,
	isEndedByAction,
	lineStatus,
	playNotationOn,
	playOn,
	positionAt,
	restoredState,
} from '@app/page/play/store/match-state';
import { BoardPreferenceService } from '@app/service/board-preference.service';
import { nextTransition } from '@app/util/chess/board-transition';
import { ScheduledAction } from '@app/util/scheduled-action';

@Injectable()
export class MatchStore
	extends signalStore({ protectedState: false }, withState(buildInitialState), withMatchComputed())
	implements BoardPresenter
{
	private readonly opponent = inject(MATCH_OPPONENT);

	private readonly analysis = inject(PositionAnalysisService, { optional: true });

	private readonly speed = inject(BoardPreferenceService).moveSpeed;

	private readonly scheduled = new ScheduledAction();

	private opponentRequest = 0;

	constructor() {
		super();

		inject(DestroyRef).onDestroy(() => {
			this.scheduled.cancel();
			this.opponent.dispose?.();
		});
	}

	restore(snapshot: MatchSnapshot): void {
		this.scheduled.cancel();
		patchState(this, restoredState(snapshot));
		this.opponent.start?.(this.snapshot());
		this.scheduleOpponentMove();
	}

	follow(snapshot: MatchSnapshot, pendingUndo: string | null = null): void {
		const known = this.record();
		const next = snapshot.record.at(-1);

		if ('string' === typeof next && !this.isPaused() && isNextEvent(known, snapshot.record)) {
			this.playNotation(next);
		} else if (!isSameRecord(known, snapshot.record)) {
			const restored = restoredState({
				...snapshot,
				explorations: this.explorations(),
				orientation: this.orientation(),
			});

			patchState(this, { ...restored, undo: playNotationOn(restored, pendingUndo) });
		}

		if (isEndedByAction(snapshot.status)) {
			patchState(this, { status: snapshot.status, undo: undefined });
		}
	}

	selectSquare(square: Square): void {
		if (!this.canMove() || undefined !== this.pendingPromotion()) {
			return;
		}

		const moves = this.movesFromSelection().filter((move) => square === move.to);

		if (0 < moves.length) {
			this.playTarget(square, moves);

			return;
		}

		const position = this.position();
		const isMovable = ChessBoard.pieceAt(position, square)?.color === position.turn;

		patchState(this, { selected: isMovable && square !== this.selected() ? square : undefined });
	}

	/**
	 * Plays a move written in notation — `Nf3`, `O-O`, `e7e8=Q` — which is how the machine
	 * opponent and every scripted exercise reach the board. `false` when it will not play.
	 */
	playNotation(notation: string): boolean {
		const position = this.livePosition();
		const move = ChessNotation.parse(position, notation);

		if (undefined === move) {
			patchState(this, { notationError: i18nRef(I18n.match.ILLEGAL_MOVE, { notation }) });

			return false;
		}

		this.commit(this.moves().length, move);

		return true;
	}

	completePromotion(promotion: PromotionPieceType): void {
		const pending = this.pendingPromotion();

		if (undefined === pending) {
			return;
		}

		const move = this.legalMoves().find(
			(legal) =>
				pending.from === legal.from && pending.to === legal.to && promotion === legal.promotion,
		);

		patchState(this, { pendingPromotion: undefined });

		if (undefined !== move) {
			this.playMove(move);
		}
	}

	cancelPromotion(): void {
		patchState(this, { pendingPromotion: undefined, selected: undefined });
	}

	resign(): void {
		if (!this.canResign()) {
			return;
		}

		this.opponent.resign?.();

		if (this.isRefereed) {
			return;
		}

		this.scheduled.cancel();
		this.opponentRequest += 1;
		patchState(this, { status: 'resigned', isOpponentThinking: false, announced: undefined });
	}

	async offerDraw(): Promise<void> {
		if (!this.canOfferDraw()) {
			return;
		}

		const positions = this.positions();
		const isAccepted = await this.opponent.offerDraw(this.turnAt(this.livePosition()));

		if (positions !== this.positions() || 'playing' !== this.status()) {
			return;
		}

		patchState(this, isAccepted ? { status: 'agreed' } : { drawOfferedPly: this.moves().length });
	}

	toggleExploration(): void {
		const game = this.game();
		const isEntering = !this.isExploring();

		patchState(this, {
			exploration: isEntering
				? {
						positions: game.positions.slice(0, game.cursor + 1),
						moves: game.moves.slice(0, game.cursor),
						cursor: game.cursor,
					}
				: undefined,
			undo: undefined,
			...(isEntering && this.keepsExplorations()
				? { explorations: openExploration(this.record(), this.explorations(), game) }
				: {}),
			selected: undefined,
			pendingPromotion: undefined,
			transition: undefined,
		});
	}

	dropUndo(cursor = this.cursor()): void {
		patchState(this, { cursor, undo: undefined, transition: undefined });
	}

	stepBackward(): void {
		if (undefined !== this.undo()) {
			this.dropUndo();

			return;
		}

		this.moveCursor(this.replay().cursor - 1);
	}

	stepForward(): void {
		this.moveCursor(this.replay().cursor + 1);
	}

	rewind(): void {
		if (!this.canStepBackward()) {
			return;
		}

		this.patchCursor(0);
		patchState(this, { transition: undefined });
	}

	flipBoard(): void {
		patchState(this, { orientation: 'white' === this.orientation() ? 'black' : 'white' });
	}

	dismissError(): void {
		patchState(this, { notationError: undefined });
	}

	private moveCursor(cursor: number): void {
		const replay = this.replay();

		if (0 > cursor || replay.moves.length < cursor) {
			return;
		}

		const isForward = replay.cursor < cursor;
		const played = replay.positions[Math.min(cursor, replay.cursor)];
		const stepped = replay.moves[Math.min(cursor, replay.cursor)];

		this.patchCursor(cursor);

		if (undefined !== played && undefined !== stepped) {
			patchState(this, {
				transition: nextTransition(played, stepped, isForward ? 'forward' : 'backward'),
			});
		}
	}

	private patchCursor(cursor: number): void {
		const exploration = this.exploration();
		const step = cursor - this.replay().cursor;

		patchState(this, {
			...(undefined === exploration ? { cursor } : { exploration: { ...exploration, cursor } }),
			...this.logged((events) => ChessRecord.walk(events, step)),
			undo: undefined,
			selected: undefined,
			pendingPromotion: undefined,
		});
	}

	/** A click on a legal target: ask which piece to promote to, or just play it. */
	private playTarget(square: Square, moves: readonly ChessMove[]): void {
		const [first] = moves;

		if (undefined === first) {
			return;
		}

		if (undefined !== first.promotion) {
			patchState(this, { pendingPromotion: { from: first.from, to: square } });

			return;
		}

		this.playMove(first);
	}

	private playMove(move: ChessMove): void {
		const exploration = this.exploration();

		if (undefined === exploration && this.isRefereed && !this.isLive()) {
			this.draftUndo(move);

			return;
		}

		if (undefined === exploration) {
			const known = this.record().length;

			this.commit(this.cursor(), move);
			this.opponent.played?.(move, known);

			return;
		}

		patchState(this, {
			exploration: playOn(exploration, move),
			...this.logged((events) => ChessRecord.append(events, 0, move)),
			selected: undefined,
			pendingPromotion: undefined,
			transition: nextTransition(positionAt(exploration), move, 'played'),
		});
	}

	private draftUndo(move: ChessMove): void {
		const original = this.moves()[this.cursor()];

		if (
			undefined !== original &&
			ChessNotation.describeLong(original) === ChessNotation.describeLong(move)
		) {
			this.stepForward();

			return;
		}

		patchState(this, {
			undo: playOn(this.game(), move),
			selected: undefined,
			pendingPromotion: undefined,
			transition: nextTransition(this.position(), move, 'played'),
		});
	}

	private commit(from: number, move: ChessMove): void {
		const isFollowing = from === this.cursor();
		const isShown = isFollowing && !this.isExploring();
		const played = positionAt({ ...this.game(), cursor: from });
		const game = playOn({ ...this.game(), cursor: from }, move);
		const cursor = isFollowing ? game.cursor : this.cursor();
		// The position just left behind is what makes this one a repetition, so the
		// verdict is read from the history the move produces, not the one it found.
		const status = lineStatus(game.positions);

		patchState(this, {
			positions: game.positions,
			moves: game.moves,
			record: this.playedRecord(from, move, 'playing' === status ? cursor : undefined),
			cursor,
			status,
			notationError: undefined,
			...(from < this.moves().length ? { drawOfferedPly: undefined, announced: undefined } : {}),
			...(isShown
				? {
						selected: undefined,
						pendingPromotion: undefined,
						transition: nextTransition(played, move, 'played'),
					}
				: {}),
		});

		this.scheduleOpponentMove();
	}

	private keepsExplorations(): boolean {
		return !this.isSpectator && 'playing' === this.status();
	}

	private isRecording(): boolean {
		return !this.isRefereed && this.keepsExplorations();
	}

	private playedRecord(from: number, move: ChessMove, back: number | undefined): ChessEvent[] {
		const stood = this.isRecording() ? this.cursor() : this.moves().length;

		return playRecord(this.record(), move, {
			from,
			stood,
			back: this.isRefereed ? undefined : back,
		});
	}

	private logged(write: EventWrite): Partial<MatchStoreProps> {
		if (this.isExploring()) {
			return this.keepsExplorations()
				? { explorations: exploreFurther(this.explorations(), write) }
				: {};
		}

		return this.isRecording() ? { record: write(this.record()) } : {};
	}

	/** Hands the turn to the machine, which answers in notation after a short pause. */
	private scheduleOpponentMove(): void {
		this.scheduled.cancel();
		const request = ++this.opponentRequest;

		if (this.isRefereed || !this.isOpponentTurn()) {
			patchState(this, { isOpponentThinking: false });

			return;
		}

		patchState(this, { isOpponentThinking: true });
		this.scheduled.run(
			() => {
				this.awaitAnalysis(request);
			},
			scaleForSpeed(THINK_DELAY, this.speed()),
		);
	}

	private awaitAnalysis(request: number): void {
		const settled = this.analysis?.whenSettled(this.livePosition());

		if (undefined === settled) {
			this.announceOpponentMove(request);

			return;
		}

		void settled.then(() => {
			if (request === this.opponentRequest) {
				this.announceOpponentMove(request);
			}
		});
	}

	/**
	 * Reveals the machine's choice in two beats: the piece lights up on its own
	 * square, and only then does the move actually get played.
	 */
	private announceOpponentMove(request: number): void {
		const position = this.livePosition();

		void this.opponent
			.reply(this.turnAt(position))
			.then((notation) => {
				this.finishOpponentMove(position, request, notation);
			})
			.catch(() => {
				if (request === this.opponentRequest) {
					patchState(this, { isOpponentThinking: false });
				}
			});
	}

	private finishOpponentMove(
		position: ChessPosition,
		request: number,
		notation: string | undefined,
	): void {
		if (
			request !== this.opponentRequest ||
			position !== this.livePosition() ||
			'playing' !== this.status()
		) {
			return;
		}

		patchState(this, {
			isOpponentThinking: false,
			announced: undefined === notation ? undefined : ChessNotation.parse(position, notation),
		});

		if (undefined === notation) {
			return;
		}

		this.scheduled.run(
			() => {
				patchState(this, { announced: undefined });
				this.playNotation(notation);
			},
			scaleForSpeed(ANNOUNCE_DELAY, this.speed()),
		);
	}

	private turnAt(position: ChessPosition): OpponentTurn {
		return {
			start: this.positions()[0] ?? position,
			moves: this.moves(),
			position,
			orientation: this.orientation(),
		};
	}
}
