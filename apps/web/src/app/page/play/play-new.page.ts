import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { PieceColor } from '@app/definition/chess.type';
import { GameKind, MatchOpponentModel } from '@app/definition/match.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { InputDirective } from '@app/directive/input.directive';
import { RadioCheckboxDirective } from '@app/directive/radio-checkbox/radio-checkbox.directive';
import { SelectDirective } from '@app/directive/select/select.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { STOCKFISH_ELO_LEVELS } from '@app/page/play/service/stockfish-opponent.service';
import { GameSetup, gameOfSetup, setupAfter } from '@app/page/play/store/game-setup';
import { normalizeElo } from '@app/page/play/store/match-state';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { GameRepository } from '@app/repository/game.repository';
import { AnalysisPreferenceService } from '@app/service/analysis-preference.service';
import { PageLoadStore } from '@app/store/page-load.store';

@Component({
	templateUrl: './play-new.page.html',
	styleUrl: './play-new.page.scss',
	imports: [SelectDirective, InputDirective, RadioCheckboxDirective, ButtonDirective, I18nPipe],
	providers: [provideI18nScope('match')],
})
export class PlayNewPage implements OnInit {
	protected readonly I18n = I18n;

	readonly stockfishEloLevels = STOCKFISH_ELO_LEVELS;
	readonly kinds: readonly GameKind[] = ['engine', 'local'];
	readonly kindLabel = {
		engine: I18n.match.ENGINE_OPPONENT,
		local: I18n.match.LOCAL_OPPONENT,
	} as const satisfies Record<GameKind, string>;

	readonly sides: readonly PieceColor[] = ['white', 'black'];
	readonly sideLabel = {
		white: I18n.match.WHITE,
		black: I18n.match.BLACK,
	} as const satisfies Record<PieceColor, string>;

	private readonly repository = inject(GameRepository);
	private readonly router = inject(Router);
	private readonly analysisPreference = inject(AnalysisPreferenceService);
	private readonly pageLoad = inject(PageLoadStore);

	readonly setup = signal<GameSetup>(setupAfter(undefined));
	readonly isLoaded = signal(false);
	readonly isFenUnreadable = signal(false);
	readonly isStarting = signal(false);

	readonly isAnalysisShown = computed(
		() => this.setup().showAnalysis ?? this.analysisPreference.isBarShown(),
	);

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	selectKind(kind: GameKind): void {
		this.patch({ kind });
	}

	selectSide(playerColor: PieceColor): void {
		this.patch({ playerColor });
	}

	selectModel(event: Event): void {
		this.patch({ opponentModel: (event.target as HTMLSelectElement).value as MatchOpponentModel });
	}

	selectElo(event: Event): void {
		this.patch({ stockfishElo: normalizeElo(Number((event.target as HTMLSelectElement).value)) });
	}

	toggleAnalysis(event: Event): void {
		this.patch({ showAnalysis: (event.target as HTMLInputElement).checked });
	}

	updateFen(event: Event): void {
		this.isFenUnreadable.set(false);
		this.patch({ fen: (event.target as HTMLInputElement).value });
	}

	async play(): Promise<void> {
		const setup: GameSetup = { ...this.setup(), showAnalysis: this.isAnalysisShown() };
		const game = gameOfSetup(setup, { uuid: crypto.randomUUID(), at: new Date() });

		if (undefined === game) {
			this.isFenUnreadable.set(true);

			return;
		}

		this.isStarting.set(true);

		try {
			await this.repository.upsert('game', game);
		} catch {
			this.isStarting.set(false);

			return;
		}

		await this.router.navigateByUrl(`/play/game/${game.uuid}`);
	}

	private patch(change: Partial<GameSetup>): void {
		this.setup.update((setup) => ({ ...setup, ...change }));
	}

	private async load(): Promise<void> {
		const latest = await this.repository.findLatest().catch(() => undefined);

		this.setup.set(setupAfter(latest));
		this.isLoaded.set(true);
	}
}
