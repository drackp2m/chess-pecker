import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { I18n, provideI18nScope } from '@app/i18n';
import { GameListComponent } from '@app/page/play/component/game-list/game-list.component';
import { latestFirst } from '@app/page/play/store/game-summary';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository } from '@app/repository/game.repository';
import { PageLoadStore } from '@app/store/page-load.store';

@Component({
	templateUrl: './play-games.page.html',
	styleUrl: './play-games.page.scss',
	imports: [GameListComponent, I18nPipe],
	providers: [provideI18nScope('match')],
})
export class PlayGamesPage implements OnInit {
	protected readonly I18n = I18n;

	private readonly repository = inject(GameRepository);
	private readonly pageLoad = inject(PageLoadStore);

	readonly games = signal<readonly GameRow[]>([]);

	readonly isLoaded = signal(false);

	readonly ongoing = computed(() => this.games().filter((game) => 'playing' === game.status));

	readonly finished = computed(() => this.games().filter((game) => 'over' === game.status));

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	private async load(): Promise<void> {
		const games = await this.repository.list('game').catch(() => []);

		this.games.set(latestFirst(games));
		this.isLoaded.set(true);
	}
}
