import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { NavRowComponent } from '@app/component/nav-row/nav-row.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { SkeletonComponent } from '@app/component/skeleton/skeleton.component';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { GameListComponent } from '@app/page/play/component/game-list/game-list.component';
import { InvitationListComponent } from '@app/page/play/component/invitation-list/invitation-list.component';
import { LiveGameListComponent } from '@app/page/play/component/live-game-list/live-game-list.component';
import { isUnfinished, latestFirst } from '@app/page/play/store/game-summary';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { GameRepository } from '@app/repository/game.repository';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { LiveGameStore } from '@app/store/live-game.store';
import { PageLoadStore } from '@app/store/page-load.store';

@Component({
	templateUrl: './play.page.html',
	imports: [
		SkeletonComponent,
		GameListComponent,
		InvitationListComponent,
		LiveGameListComponent,
		NavRowComponent,
		PanelComponent,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('match')],
})
export class PlayPage implements OnInit {
	protected readonly I18n = I18n;

	private readonly repository = inject(GameRepository);
	private readonly pageLoad = inject(PageLoadStore);

	readonly invitations = inject(GameInvitationStore);

	readonly liveGames = inject(LiveGameStore);

	private readonly games = signal<readonly GameRow[]>([]);

	readonly isLoaded = signal(false);

	readonly unfinished = computed(() => this.games().filter(isUnfinished));

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	private async load(): Promise<void> {
		const games = await this.repository.list('game').catch(() => []);

		this.games.set(latestFirst(games));
		this.isLoaded.set(true);
	}
}
