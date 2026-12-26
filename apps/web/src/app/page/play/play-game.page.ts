import { Component, OnInit, computed, inject } from '@angular/core';
import { ChessNotation, ChessRecord, PieceColor } from '@chesspecker/chess';
import { firstValueFrom } from 'rxjs';

import { ChessBoardComponent } from '@app/component/chess-board/chess-board.component';
import { ChessPieceComponent } from '@app/component/chess-piece/chess-piece.component';
import { BOARD_PRESENTER } from '@app/definition/board-presenter.interface';
import { DRAW_HEADLINE } from '@app/definition/draw-reason.constant';
import type { TranslationRef } from '@app/definition/i18n.type';
import type { GameView } from '@app/definition/lineage.type';
import { GameResult } from '@app/definition/match.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, i18nRef, provideI18nScope } from '@app/i18n';
import { GameVisibilityComponent } from '@app/page/play/component/game-visibility/game-visibility.component';
import { LineagePathComponent } from '@app/page/play/component/lineage-path/lineage-path.component';
import { LiveNoticeComponent } from '@app/page/play/component/live-notice/live-notice.component';
import { MatchAnalysisComponent } from '@app/page/play/component/match-analysis/match-analysis.component';
import { PlayerClockComponent } from '@app/page/play/component/player-clock/player-clock.component';
import { RematchComponent } from '@app/page/play/component/rematch/rematch.component';
import { ResignMatchModalComponent } from '@app/page/play/component/resign-match-modal/resign-match-modal.component';
import { TimeControlComponent } from '@app/page/play/component/time-control/time-control.component';
import { UndoNoticeComponent } from '@app/page/play/component/undo-notice/undo-notice.component';
import { EngineOpponent } from '@app/page/play/service/engine-opponent';
import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { GameDateService } from '@app/page/play/service/game-date.service';
import { injectResolvedGame } from '@app/page/play/service/game.resolver';
import { LiveCopyService } from '@app/page/play/service/live-copy.service';
import { LiveExplorationService } from '@app/page/play/service/live-exploration.service';
import {
	LiveMatchService,
	injectLiveMatch,
	injectLiveSeat,
	unansweredOf,
} from '@app/page/play/service/live-match.service';
import { LiveUndoService } from '@app/page/play/service/live-undo.service';
import { LocalOpponent } from '@app/page/play/service/local-opponent';
import { LostConnectionNoticeService } from '@app/page/play/service/lost-connection-notice.service';
import { MATCH_OPPONENT, MatchOpponent } from '@app/page/play/service/match-opponent';
import { MatchPersistenceService } from '@app/page/play/service/match-persistence.service';
import { PgnExporterService } from '@app/page/play/service/pgn-exporter.service';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { PositionAnalysisService } from '@app/page/play/service/position-analysis.service';
import { PositionSaverService } from '@app/page/play/service/position-saver.service';
import { RecordedClockService } from '@app/page/play/service/recorded-clock.service';
import { SpectatorOpponent } from '@app/page/play/service/spectator-opponent';
import { neutralOutcome } from '@app/page/play/store/game-summary';
import { endingHeadline, friendSeatOf } from '@app/page/play/store/live-match';
import {
	gameOf,
	outcomeOf,
	snapshotOfDetail,
	snapshotOfGame,
} from '@app/page/play/store/match-game';
import { MatchStore } from '@app/page/play/store/match.store';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { AnalysisPreferenceService } from '@app/service/analysis-preference.service';
import { ModalStore } from '@app/store/modal.store';
import { SessionStore } from '@app/store/session.store';
import { OpenedGame } from '@app/use-case/open-game.use-case';
import { LineageMapper } from '@app/util/lineage-mapper';
import { PgnClock } from '@app/util/pgn-clock';

function opposite(color: PieceColor): PieceColor {
	return 'white' === color ? 'black' : 'white';
}

function injectOpponent(): MatchOpponent {
	const opened = injectResolvedGame();

	if (undefined !== injectLiveSeat()) {
		return inject(FriendOpponent);
	}

	if ('seen' === opened.kind || 'imported' === opened.game.kind) {
		return inject(SpectatorOpponent);
	}

	return 'local' === opened.game.kind ? inject(LocalOpponent) : inject(EngineOpponent);
}

function viewOf(opened: OpenedGame): GameView | undefined {
	if ('seen' === opened.kind) {
		return LineageMapper.ofGameDetail(opened.game);
	}

	return 'imported' === opened.game.kind ? LineageMapper.ofGameRow(opened.game) : undefined;
}

function hasPlayed(opened: OpenedGame): boolean {
	return 'seen' === opened.kind
		? undefined !== opened.playerColor || undefined !== opened.game.visibility
		: 'imported' !== opened.game.kind;
}

@Component({
	templateUrl: './play-game.page.html',
	styleUrl: './play-game.page.scss',
	imports: [
		ChessBoardComponent,
		ChessPieceComponent,
		GameVisibilityComponent,
		LineagePathComponent,
		LiveNoticeComponent,
		MatchAnalysisComponent,
		PlayerClockComponent,
		RematchComponent,
		TimeControlComponent,
		UndoNoticeComponent,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [
		provideI18nScope('match'),
		EngineOpponent,
		FriendOpponent,
		LocalOpponent,
		SpectatorOpponent,
		{ provide: MATCH_OPPONENT, useFactory: injectOpponent },
		MatchStore,
		LiveCopyService,
		LiveExplorationService,
		LiveMatchService,
		LiveUndoService,
		LostConnectionNoticeService,
		MatchPersistenceService,
		PositionAnalysisService,
		RecordedClockService,
		{ provide: BOARD_PRESENTER, useExisting: MatchStore },
	],
})
export class PlayGamePage implements OnInit {
	protected readonly I18n = I18n;

	readonly store = inject(MatchStore);

	readonly live = injectLiveMatch();

	readonly clocks = this.live ?? inject(RecordedClockService);

	readonly names = inject(PlayerNameService);

	readonly dates = inject(GameDateService);

	private readonly opened = injectResolvedGame();
	private readonly lostConnectionNotice = inject(LostConnectionNoticeService);
	private readonly liveCopy = inject(LiveCopyService);
	private readonly liveExploration = inject(LiveExplorationService);
	private readonly persistence = inject(MatchPersistenceService);
	private readonly analysisPreference = inject(AnalysisPreferenceService);
	private readonly modalStore = inject(ModalStore);
	private readonly positionSaver = inject(PositionSaverService);
	private readonly exporter = inject(PgnExporterService);
	private readonly session = inject(SessionStore);

	readonly uuid = this.opened.game.uuid;

	readonly timeControl =
		this.opened.game.timeControl ?? PgnClock.controlOf(this.opened.game.headers ?? {});

	readonly seen = viewOf(this.opened);

	readonly via = 'seen' === this.opened.kind ? this.opened.via : undefined;

	readonly canChooseVisibility = hasPlayed(this.opened);

	readonly rival = friendSeatOf(this.opened, this.session.user()?.uuid)?.rival;

	readonly canAskRematch = computed(
		() => this.session.isAuthenticated() && this.store.isFinished(),
	);

	readonly headline = computed<TranslationRef>(() => {
		if (this.store.isExploring()) {
			return i18nRef(I18n.common.FREE_PLAY_HEADLINE);
		}

		if (!this.store.isLive() && !this.store.isPaused()) {
			return i18nRef(I18n.match.REVIEWING);
		}

		return this.describeStatus();
	});

	readonly isCheck = computed(() => undefined !== this.store.checkedSquare());

	readonly canOfferDraw = computed(() => this.live?.canOfferDraw() ?? this.store.canOfferDraw());

	readonly isAnalysisShown = computed(
		() =>
			(undefined === this.live || this.store.isFinished()) &&
			(this.store.showAnalysis() ?? this.analysisPreference.isBarShown()),
	);

	readonly result = computed<GameResult | null>(() => {
		if (undefined !== this.live) {
			return this.live.result();
		}

		if (undefined !== this.seen) {
			return this.seen.result;
		}

		const kind = 'local' === this.opened.game.kind ? 'local' : 'engine';

		return outcomeOf(this.store.snapshot(), kind).result;
	});

	ngOnInit(): void {
		if (undefined !== this.live) {
			this.live.open();
			this.liveExploration.watch(this.uuid, unansweredOf(this.opened).explorations);
			this.liveCopy.watch(this.uuid);
			this.lostConnectionNotice.watch(this.timeControl ?? '');
		} else if ('seen' === this.opened.kind) {
			this.store.restore(snapshotOfDetail(this.opened.game, this.opened.playerColor));
		} else if ('imported' === this.opened.game.kind) {
			this.store.restore(snapshotOfGame(this.opened.game));
		} else {
			this.persistence.open(this.opened.game);
		}
	}

	async resign(): Promise<void> {
		const modal = await this.modalStore.open(ResignMatchModalComponent, {
			isUpsideDown: this.store.livePosition().turn === this.store.upsideDownColor(),
		});

		if (await firstValueFrom(modal.instance.onClose$)) {
			this.store.resign();
		}
	}

	offerDraw(): void {
		if (undefined === this.live) {
			void this.store.offerDraw();
		} else {
			this.live.offerDraw();
		}
	}

	savePosition(): void {
		const line = this.store.history().map((move) => ChessNotation.describeLong(move));

		void this.positionSaver.ask({
			fen: this.store.fen(),
			source: {
				gameUuid: this.uuid,
				...ChessRecord.locate(this.store.record(), line),
				...(undefined === this.via ? {} : { via: this.via }),
			},
		});
	}

	exportPgn(): void {
		this.exporter.downloadGame(this.current());
	}

	copyFen(): void {
		void this.exporter.copyFen(this.store.fen());
	}

	private current(): OpenedGame {
		if (undefined !== this.live) {
			return { kind: 'seen', game: this.live.detail() };
		}

		if ('seen' === this.opened.kind || 'imported' === this.opened.game.kind) {
			return this.opened;
		}

		const { uuid, kind, createdAt, updatedAt } = this.opened.game;

		return {
			kind: 'own',
			game: {
				...this.opened.game,
				...gameOf(this.store.snapshot(), { uuid, kind, createdAt, updatedAt }),
			},
		};
	}

	private describeStatus(): TranslationRef {
		if (undefined !== this.live) {
			return this.live.headline();
		}

		if (undefined !== this.seen) {
			return endingHeadline(this.opened, this.store.status()) ?? neutralOutcome(this.seen);
		}

		const status = this.store.status();
		const side = this.store.livePosition().turn;

		switch (status) {
			case 'playing':
				return this.describePlaying();
			case 'checkmate':
				return this.describeCheckmate(side);
			case 'resigned':
				return this.describeResigned(side);
			case 'stalemate':
				return i18nRef(I18n.common.STALEMATE);
			case 'agreed':
				return i18nRef(I18n.match.DRAW_AGREED);
			case 'timeout':
			case 'abandoned':
				return i18nRef(I18n.match.LOCAL_WINNER, { side: opposite(side) });
			case 'insufficient-material':
			case 'fifty-move':
			case 'threefold-repetition':
				return i18nRef(DRAW_HEADLINE[status]);
		}
	}

	private describeResigned(side: PieceColor): TranslationRef {
		return this.store.isFaceToFace
			? i18nRef(I18n.match.LOCAL_RESIGNED, { side })
			: i18nRef(I18n.match.RESIGNED);
	}

	private describeCheckmate(mated: PieceColor): TranslationRef {
		if (this.store.isFaceToFace) {
			return i18nRef(I18n.match.LOCAL_CHECKMATE, { side: opposite(mated) });
		}

		return i18nRef(
			mated === this.store.playerColor() ? I18n.match.CHECKMATE_LOST : I18n.match.CHECKMATE_WON,
		);
	}

	private describePlaying(): TranslationRef {
		const side = this.store.livePosition().turn;

		if (this.store.isFaceToFace) {
			return this.store.isDrawDeclined()
				? i18nRef(I18n.match.LOCAL_DRAW_DECLINED, { side: opposite(side) })
				: i18nRef(I18n.match.LOCAL_TURN, { side });
		}

		if (this.store.isDrawDeclined()) {
			return i18nRef(I18n.match.DRAW_DECLINED);
		}

		return i18nRef(this.store.isPlayerTurn() ? I18n.match.YOUR_MOVE : I18n.match.MACHINE_THINKING);
	}
}
