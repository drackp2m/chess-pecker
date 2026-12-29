import { Component, computed, inject, input } from '@angular/core';
import type { PieceColor } from '@chesspecker/chess';

import { BadgeComponent } from '@app/component/badge/badge.component';
import { StageStatusComponent } from '@app/component/stage-status/stage-status.component';
import { DRAW_HEADLINE } from '@app/definition/draw-reason.constant';
import type { TranslationRef } from '@app/definition/i18n.type';
import type { GameView } from '@app/definition/lineage.type';
import { I18n, i18nRef } from '@app/i18n';
import { TimeControlComponent } from '@app/page/play/component/time-control/time-control.component';
import { injectResolvedGame } from '@app/page/play/service/game.resolver';
import { injectLiveMatch } from '@app/page/play/service/live-match.service';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { neutralOutcome } from '@app/page/play/store/game-summary';
import { endingHeadline } from '@app/page/play/store/live-match';
import { MatchStore } from '@app/page/play/store/match.store';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { I18nService } from '@app/service/i18n.service';

function opposite(color: PieceColor): PieceColor {
	return 'white' === color ? 'black' : 'white';
}

@Component({
	selector: 'app-match-status',
	templateUrl: './match-status.component.html',
	imports: [BadgeComponent, StageStatusComponent, TimeControlComponent, I18nPipe],
})
export class MatchStatusComponent {
	protected readonly I18n = I18n;

	readonly seen = input<GameView>();
	readonly timeControl = input<string>();

	readonly store = inject(MatchStore);

	private readonly live = injectLiveMatch();
	private readonly opened = injectResolvedGame();
	private readonly names = inject(PlayerNameService);
	private readonly i18n = inject(I18nService);

	readonly isCheck = computed(
		() => undefined !== this.store.checkedSquare() && !this.store.isFinished(),
	);

	readonly context = computed(() => {
		const seen = this.seen();

		if (undefined !== seen) {
			return this.names.versus(seen);
		}

		if (this.store.isFaceToFace) {
			return this.i18n.translate(I18n.match.LOCAL_GAME);
		}

		const opponent =
			'stockfish' === this.store.opponentModel()
				? 'Stockfish 18 Lite'
				: this.i18n.translate(I18n.match.LEGACY_ENGINE);

		return this.i18n.translate(I18n.match.AGAINST_OPPONENT, { opponent });
	});

	readonly headline = computed<TranslationRef>(() => {
		if (this.store.isExploring()) {
			return i18nRef(I18n.common.FREE_PLAY_HEADLINE);
		}

		if (!this.store.isLive() && !this.store.isPaused()) {
			return i18nRef(I18n.match.REVIEWING);
		}

		return this.describeStatus();
	});

	private describeStatus(): TranslationRef {
		if (undefined !== this.live) {
			return this.live.headline();
		}

		const seen = this.seen();

		if (undefined !== seen) {
			return endingHeadline(this.opened, this.store.status()) ?? neutralOutcome(seen);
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
