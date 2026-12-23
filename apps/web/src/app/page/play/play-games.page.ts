import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { GameListComponent } from '@app/page/play/component/game-list/game-list.component';
import { LiveGameListComponent } from '@app/page/play/component/live-game-list/live-game-list.component';
import { isUnfinished, latestFirst } from '@app/page/play/store/game-summary';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository } from '@app/repository/game.repository';
import { LiveGameStore } from '@app/store/live-game.store';
import { PageLoadStore } from '@app/store/page-load.store';

const PAGE_SIZE = 50;

@Component({
	templateUrl: './play-games.page.html',
	styleUrl: './play-games.page.scss',
	imports: [
		GameListComponent,
		LiveGameListComponent,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('match')],
})
export class PlayGamesPage implements OnInit {
	protected readonly I18n = I18n;

	private readonly repository = inject(GameRepository);
	private readonly pageLoad = inject(PageLoadStore);

	readonly liveGames = inject(LiveGameStore);

	readonly games = signal<readonly GameRow[]>([]);

	readonly isLoaded = signal(false);

	readonly ongoing = computed(() => this.games().filter(isUnfinished));

	readonly finished = computed(() => this.games().filter((game) => !isUnfinished(game)));

	private readonly shownCount = signal(PAGE_SIZE);

	readonly shown = computed(() => this.finished().slice(0, this.shownCount()));

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	showMore(): void {
		this.shownCount.update((count) => count + PAGE_SIZE);
	}

	private async load(): Promise<void> {
		const games = await this.repository.list('game').catch(() => []);

		this.games.set(latestFirst(games));
		this.isLoaded.set(true);
	}
}
