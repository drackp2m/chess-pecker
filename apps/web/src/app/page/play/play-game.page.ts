import { Component, OnInit, computed, inject } from '@angular/core';
import { ChessNotation, ChessRecord } from '@chesspecker/chess';
import { firstValueFrom } from 'rxjs';

import { BoardStageComponent } from '@app/component/board-stage/board-stage.component';
import { StageToggleComponent } from '@app/component/board-stage/stage-toggle.component';
import { ChessBoardComponent } from '@app/component/chess-board/chess-board.component';
import { ChessPieceComponent } from '@app/component/chess-piece/chess-piece.component';
import { MoveHistoryComponent } from '@app/component/move-history/move-history.component';
import { NoticeComponent } from '@app/component/notice/notice.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { BOARD_PRESENTER } from '@app/definition/board-presenter.interface';
import type { GameView } from '@app/definition/lineage.type';
import { GameResult } from '@app/definition/match.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { StageExtraDirective } from '@app/directive/stage-extra.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { CapturedRowComponent } from '@app/page/play/component/captured-row/captured-row.component';
import { GameVisibilityComponent } from '@app/page/play/component/game-visibility/game-visibility.component';
import { LineagePathComponent } from '@app/page/play/component/lineage-path/lineage-path.component';
import { LiveNoticeComponent } from '@app/page/play/component/live-notice/live-notice.component';
import { MatchAnalysisComponent } from '@app/page/play/component/match-analysis/match-analysis.component';
import { MatchStatusComponent } from '@app/page/play/component/match-status/match-status.component';
import { PlayerClockComponent } from '@app/page/play/component/player-clock/player-clock.component';
import { RematchComponent } from '@app/page/play/component/rematch/rematch.component';
import { ResignMatchModalComponent } from '@app/page/play/component/resign-match-modal/resign-match-modal.component';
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
import { LiveUndoService, injectLiveUndo } from '@app/page/play/service/live-undo.service';
import { LocalOpponent } from '@app/page/play/service/local-opponent';
import { LostConnectionNoticeService } from '@app/page/play/service/lost-connection-notice.service';
import { MATCH_OPPONENT, MatchOpponent } from '@app/page/play/service/match-opponent';
import { MatchPersistenceService } from '@app/page/play/service/match-persistence.service';
import { PgnExporterService } from '@app/page/play/service/pgn-exporter.service';
import { PositionAnalysisService } from '@app/page/play/service/position-analysis.service';
import { PositionSaverService } from '@app/page/play/service/position-saver.service';
import { RecordedClockService } from '@app/page/play/service/recorded-clock.service';
import { SpectatorOpponent } from '@app/page/play/service/spectator-opponent';
import { friendSeatOf } from '@app/page/play/store/live-match';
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

const RESERVE = 260;
const RESERVE_WITH_CLOCKS = 310;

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
		BoardStageComponent,
		CapturedRowComponent,
		ChessBoardComponent,
		ChessPieceComponent,
		GameVisibilityComponent,
		LineagePathComponent,
		LiveNoticeComponent,
		MatchAnalysisComponent,
		MatchStatusComponent,
		MoveHistoryComponent,
		NoticeComponent,
		PanelComponent,
		PlayerClockComponent,
		RematchComponent,
		StageToggleComponent,
		UndoNoticeComponent,
		ButtonDirective,
		RouterLinkDirective,
		StageExtraDirective,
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

	private readonly undo = injectLiveUndo();

	readonly isAsking = computed(
		() => true === this.live?.isAsking() || true === this.undo?.isAsking(),
	);

	readonly clocks = this.live ?? inject(RecordedClockService);

	readonly reserve = computed(() =>
		undefined === this.clocks.top() ? RESERVE : RESERVE_WITH_CLOCKS,
	);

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
}
