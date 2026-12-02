import { Component, OnInit, computed, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { ChessBoardComponent } from '@app/component/chess-board/chess-board.component';
import { ChessPieceComponent } from '@app/component/chess-piece/chess-piece.component';
import { BOARD_PRESENTER } from '@app/definition/board-presenter.interface';
import { PieceColor } from '@app/definition/chess.type';
import { DRAW_HEADLINE } from '@app/definition/draw-reason.constant';
import type { TranslationRef } from '@app/definition/i18n.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, i18nRef, provideI18nScope } from '@app/i18n';
import { MatchAnalysisComponent } from '@app/page/play/component/match-analysis/match-analysis.component';
import { ResignMatchModalComponent } from '@app/page/play/component/resign-match-modal/resign-match-modal.component';
import { EngineOpponent } from '@app/page/play/service/engine-opponent';
import { injectResolvedGame } from '@app/page/play/service/game.resolver';
import { LocalOpponent } from '@app/page/play/service/local-opponent';
import { MATCH_OPPONENT, MatchOpponent } from '@app/page/play/service/match-opponent';
import { MatchPersistenceService } from '@app/page/play/service/match-persistence.service';
import { PositionAnalysisService } from '@app/page/play/service/position-analysis.service';
import { MatchStore } from '@app/page/play/store/match.store';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { AnalysisPreferenceService } from '@app/service/analysis-preference.service';
import { ModalStore } from '@app/store/modal.store';

function opposite(color: PieceColor): PieceColor {
	return 'white' === color ? 'black' : 'white';
}

@Component({
	templateUrl: './play-game.page.html',
	styleUrl: './play-game.page.scss',
	imports: [
		ChessBoardComponent,
		ChessPieceComponent,
		MatchAnalysisComponent,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [
		provideI18nScope('match'),
		EngineOpponent,
		LocalOpponent,
		{
			provide: MATCH_OPPONENT,
			useFactory: (): MatchOpponent =>
				'local' === injectResolvedGame().kind ? inject(LocalOpponent) : inject(EngineOpponent),
		},
		MatchStore,
		MatchPersistenceService,
		PositionAnalysisService,
		{ provide: BOARD_PRESENTER, useExisting: MatchStore },
	],
})
export class PlayGamePage implements OnInit {
	protected readonly I18n = I18n;

	readonly store = inject(MatchStore);

	private readonly game = injectResolvedGame();
	private readonly persistence = inject(MatchPersistenceService);
	private readonly analysisPreference = inject(AnalysisPreferenceService);
	private readonly modalStore = inject(ModalStore);

	readonly headline = computed<TranslationRef>(() => {
		if (this.store.isExploring()) {
			return i18nRef(I18n.common.FREE_PLAY_HEADLINE);
		}

		if (!this.store.isLive()) {
			return i18nRef(I18n.match.REVIEWING);
		}

		return this.describeStatus();
	});

	readonly isCheck = computed(() => undefined !== this.store.checkedSquare());

	readonly isAnalysisShown = computed(
		() => this.store.showAnalysis() ?? this.analysisPreference.isBarShown(),
	);

	ngOnInit(): void {
		this.persistence.open(this.game);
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

	private describeStatus(): TranslationRef {
		const status = this.store.status();
		const side = this.store.livePosition().turn;

		switch (status) {
			case 'playing':
				return this.describePlaying();
			case 'checkmate':
				return this.describeCheckmate(side);
			case 'resigned':
				return this.store.isFaceToFace
					? i18nRef(I18n.match.LOCAL_RESIGNED, { side })
					: i18nRef(I18n.match.RESIGNED);
			case 'stalemate':
				return i18nRef(I18n.common.STALEMATE);
			case 'agreed':
				return i18nRef(I18n.match.DRAW_AGREED);
			case 'insufficient-material':
			case 'fifty-move':
			case 'threefold-repetition':
				return i18nRef(DRAW_HEADLINE[status]);
		}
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
