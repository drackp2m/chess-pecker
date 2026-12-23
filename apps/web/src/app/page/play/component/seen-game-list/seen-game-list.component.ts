import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, computed, inject, input } from '@angular/core';
import type { GameDetail } from '@chesspecker/api-definitions';

import type { TranslationRef } from '@app/definition/i18n.type';
import type { GameView } from '@app/definition/lineage.type';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n } from '@app/i18n';
import { TimeControlComponent } from '@app/page/play/component/time-control/time-control.component';
import { GameDateService } from '@app/page/play/service/game-date.service';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { neutralOutcome } from '@app/page/play/store/game-summary';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LineageMapper } from '@app/util/lineage-mapper';

interface SeenGameRow {
	readonly game: GameDetail;
	readonly view: GameView;
	readonly outcome: TranslationRef;
	readonly date: string;
}

@Component({
	selector: 'app-seen-game-list',
	templateUrl: './seen-game-list.component.html',
	styleUrl: './seen-game-list.component.scss',
	imports: [NgTemplateOutlet, RouterLinkDirective, TimeControlComponent, I18nPipe],
})
export class SeenGameListComponent {
	protected readonly I18n = I18n;

	readonly games = input.required<readonly GameDetail[]>();
	readonly footer = input<TemplateRef<{ $implicit: GameDetail }>>();

	readonly names = inject(PlayerNameService);

	private readonly dates = inject(GameDateService);

	readonly rows = computed<readonly SeenGameRow[]>(() =>
		this.games().map((game) => {
			const view = LineageMapper.ofGameDetail(game);

			return {
				game,
				view,
				outcome: neutralOutcome(view),
				date: this.dates.describe(game.headers, view.createdAt),
			};
		}),
	);

	link(game: GameView): string {
		return `/play/game/${game.uuid}`;
	}
}
