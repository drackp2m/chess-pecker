import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';

import { BadgeComponent } from '@app/component/badge/badge.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import type { ReturningPage } from '@app/definition/returning-page.interface';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { GameListComponent } from '@app/page/play/component/game-list/game-list.component';
import { LiveGameListComponent } from '@app/page/play/component/live-game-list/live-game-list.component';
import { ListedGame, isUnfinished, latestFirst } from '@app/page/play/store/game-summary';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { GameRepository } from '@app/repository/game.repository';
import { LiveGameStore } from '@app/store/live-game.store';
import { PageLoadStore } from '@app/store/page-load.store';

const PAGE_SIZE = 50;

@Component({
	templateUrl: './play-games.page.html',
	imports: [
		SkeletonComponent,
		BadgeComponent,
		GameListComponent,
		LiveGameListComponent,
		PanelComponent,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('match')],
})
export class PlayGamesPage implements OnInit, ReturningPage {
	protected readonly I18n = I18n;

	private readonly repository = inject(GameRepository);
	private readonly friendGameRepository = inject(FriendGameRepository);
	private readonly pageLoad = inject(PageLoadStore);

	readonly liveGames = inject(LiveGameStore);

	readonly games = signal<readonly ListedGame[]>([]);

	readonly isLoaded = signal(false);

	readonly ongoing = computed(() => this.games().filter(isUnfinished));

	readonly finished = computed(() => this.games().filter((game) => !isUnfinished(game)));

	private readonly shownCount = signal(PAGE_SIZE);

	readonly shown = computed(() => this.finished().slice(0, this.shownCount()));

	constructor() {
		effect(() => {
			if (0 < this.liveGames.savedCount()) {
				void untracked(() => this.load());
			}
		});
	}

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	onReturn(): void {
		void this.pageLoad.track(this.load());
	}

	showMore(): void {
		this.shownCount.update((count) => count + PAGE_SIZE);
	}

	private async load(): Promise<void> {
		const [games, friendGames] = await Promise.all([
			this.repository.list('game').catch(() => []),
			this.friendGameRepository.list('friendGame').catch(() => []),
		]);

		const finishedWithFriends = friendGames.filter(({ status }) => 'over' === status);

		this.games.set(latestFirst<ListedGame>([...games, ...finishedWithFriends]));
		this.isLoaded.set(true);
	}
}
