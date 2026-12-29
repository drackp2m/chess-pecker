import { Component, DestroyRef, computed, effect, inject, input } from '@angular/core';
import { ChessMoveGenerator, PieceColor } from '@chesspecker/chess';

import { GameResult } from '@app/definition/match.type';
import { I18n } from '@app/i18n';
import { readGauge, readResult } from '@app/page/play/component/match-analysis/evaluation-gauge';
import { PositionAnalysisService } from '@app/page/play/service/position-analysis.service';
import { MatchStore } from '@app/page/play/store/match.store';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { AnalysisPreferenceService } from '@app/service/analysis-preference.service';

const FULL_SHARE = 100;

interface GaugeLayer {
	readonly color: PieceColor;
	readonly clip: string;
}

interface GaugeBar {
	readonly split: number;
	readonly label: string | undefined;
	readonly isTrailingAhead: boolean;
	readonly layers: readonly GaugeLayer[];
}

@Component({
	selector: 'app-match-analysis',
	templateUrl: './match-analysis.component.html',
	styleUrl: './match-analysis.component.scss',
	imports: [I18nPipe],
})
export class MatchAnalysisComponent {
	protected readonly I18n = I18n;

	readonly isGaugeShown = input(false);

	readonly result = input<GameResult | null>(null);

	readonly store = inject(MatchStore);

	readonly analysis = inject(PositionAnalysisService);

	readonly preference = inject(AnalysisPreferenceService);

	readonly status = computed(() => {
		const replay = this.store.replay();

		return ChessMoveGenerator.status(
			this.store.position(),
			replay.positions.slice(0, replay.cursor),
		);
	});

	private readonly shownResult = computed(() =>
		this.store.isLive() && !this.store.isExploring() ? this.result() : null,
	);

	readonly bar = computed<GaugeBar>(() => {
		const result = this.shownResult();
		const gauge =
			null === result
				? readGauge(this.status(), this.store.position(), this.analysis.evaluation())
				: readResult(result);
		const leading = this.store.orientation();
		const split = 'white' === leading ? gauge.whiteShare : FULL_SHARE - gauge.whiteShare;

		return {
			split,
			label: gauge.label,
			isTrailingAhead: leading !== gauge.leader,
			layers: [
				{ color: opposite(leading), clip: 'none' },
				{ color: leading, clip: `inset(0 ${String(FULL_SHARE - split)}% 0 0)` },
			],
		};
	});

	constructor() {
		effect(() => {
			if (this.isGaugeShown() && null === this.shownResult() && 'playing' === this.status()) {
				const replay = this.store.replay();
				const position = this.store.position();
				const game = {
					start: replay.positions[0] ?? position,
					moves: replay.moves.slice(0, replay.cursor),
				};

				this.analysis.analyse(game, position, this.preference.depth());
			} else {
				this.analysis.halt();
			}
		});

		inject(DestroyRef).onDestroy(() => {
			this.analysis.halt();
		});
	}
}

function opposite(color: PieceColor): PieceColor {
	return 'white' === color ? 'black' : 'white';
}
