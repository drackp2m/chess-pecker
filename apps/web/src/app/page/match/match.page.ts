import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ChessBoardComponent } from '@app/component/chess-board/chess-board.component';
import { ChessPieceComponent } from '@app/component/chess-piece/chess-piece.component';
import { BOARD_PRESENTER } from '@app/definition/board-presenter.interface';
import { PieceColor } from '@app/definition/chess.type';
import { DRAW_HEADLINE } from '@app/definition/draw-reason.constant';
import { MatchOpponentModel } from '@app/definition/match.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { InputDirective } from '@app/directive/input.directive';
import { RadioCheckboxDirective } from '@app/directive/radio-checkbox/radio-checkbox.directive';
import { SelectDirective } from '@app/directive/select/select.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { MatchAnalysisComponent } from '@app/page/match/component/match-analysis/match-analysis.component';
import { ResignMatchModalComponent } from '@app/page/match/component/resign-match-modal/resign-match-modal.component';
import { EngineOpponent } from '@app/page/match/service/engine-opponent';
import { MATCH_OPPONENT } from '@app/page/match/service/match-opponent';
import { MatchPersistenceService } from '@app/page/match/service/match-persistence.service';
import { PositionAnalysisService } from '@app/page/match/service/position-analysis.service';
import { STOCKFISH_ELO_LEVELS } from '@app/page/match/service/stockfish-opponent.service';
import type { StockfishElo } from '@app/page/match/service/stockfish-opponent.service';
import { MatchStore } from '@app/page/match/store/match.store';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { AnalysisPreferenceService } from '@app/service/analysis-preference.service';
import { ModalStore } from '@app/store/modal.store';
import { PageLoadStore } from '@app/store/page-load.store';

@Component({
	templateUrl: './match.page.html',
	styleUrl: './match.page.scss',
	imports: [
		ChessBoardComponent,
		ChessPieceComponent,
		MatchAnalysisComponent,
		ButtonDirective,
		InputDirective,
		RadioCheckboxDirective,
		SelectDirective,
		I18nPipe,
	],
	providers: [
		provideI18nScope('match'),
		{ provide: MATCH_OPPONENT, useClass: EngineOpponent },
		MatchStore,
		MatchPersistenceService,
		PositionAnalysisService,
		{ provide: BOARD_PRESENTER, useExisting: MatchStore },
	],
})
export class MatchPage implements OnInit {
	protected readonly I18n = I18n;

	readonly store = inject(MatchStore);
	readonly persistence = inject(MatchPersistenceService);
	readonly stockfishEloLevels = STOCKFISH_ELO_LEVELS;

	private readonly analysisPreference = inject(AnalysisPreferenceService);
	private readonly pageLoad = inject(PageLoadStore);
	private readonly modalStore = inject(ModalStore);

	readonly fenDraft = signal('');

	readonly headline = computed(() => {
		if (this.store.isExploring()) {
			return I18n.common.FREE_PLAY_HEADLINE;
		}

		if (!this.store.isLive()) {
			return I18n.match.REVIEWING;
		}

		const status = this.store.status();

		switch (status) {
			case 'idle':
				return I18n.match.CHOOSE_SIDE;
			case 'checkmate':
				return this.store.livePosition().turn === this.store.playerColor()
					? I18n.match.CHECKMATE_LOST
					: I18n.match.CHECKMATE_WON;
			case 'stalemate':
				return I18n.common.STALEMATE;
			case 'insufficient-material':
			case 'fifty-move':
			case 'threefold-repetition':
				return DRAW_HEADLINE[status];
			case 'resigned':
				return I18n.match.RESIGNED;
			case 'agreed':
				return I18n.match.DRAW_AGREED;
			case 'playing':
				return this.describePlaying();
		}
	});

	readonly isCheck = computed(() => undefined !== this.store.checkedSquare());

	readonly isAnalysisShown = computed(
		() => this.store.showAnalysis() ?? this.analysisPreference.isBarShown(),
	);

	ngOnInit(): void {
		void this.pageLoad.track(this.persistence.open());
	}

	playAs(color: PieceColor): void {
		this.store.setShowAnalysis(this.isAnalysisShown());
		this.store.startMatch(color);
	}

	loadFen(): void {
		this.store.setShowAnalysis(this.isAnalysisShown());

		if (this.store.loadPosition(this.fenDraft().trim())) {
			this.fenDraft.set('');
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
		void this.store.offerDraw();
	}

	updateFenDraft(event: Event): void {
		this.fenDraft.set((event.target as HTMLInputElement).value);
	}

	selectOpponent(event: Event): void {
		this.store.setOpponentModel((event.target as HTMLSelectElement).value as MatchOpponentModel);
	}

	selectElo(event: Event): void {
		this.store.setStockfishElo(Number((event.target as HTMLSelectElement).value) as StockfishElo);
	}

	toggleAnalysis(event: Event): void {
		this.store.setShowAnalysis((event.target as HTMLInputElement).checked);
	}

	private describePlaying(): string {
		if (this.store.isDrawDeclined()) {
			return I18n.match.DRAW_DECLINED;
		}

		return this.store.isPlayerTurn() ? I18n.match.YOUR_MOVE : I18n.match.MACHINE_THINKING;
	}
}
