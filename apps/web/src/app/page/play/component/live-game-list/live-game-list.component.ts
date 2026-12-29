import { Component, computed, inject } from '@angular/core';

import { AvatarComponent } from '@app/component/avatar/avatar.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, i18nRef } from '@app/i18n';
import { TimeControlComponent } from '@app/page/play/component/time-control/time-control.component';
import { GameDateService } from '@app/page/play/service/game-date.service';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LiveGameStore, ShownLiveGame } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { UnansweredPlayStore } from '@app/store/unanswered-play.store';
import { colorIn, isTurnOf, mostUrgentFirst } from '@app/util/live-game-turn';

interface LiveGameItem {
	readonly uuid: string;
	readonly rivalUuid: string;
	readonly username: string;
	readonly timeControl: string;
	readonly turn: TranslationRef;
	readonly isMyTurn: boolean;
	readonly savedAt: Date | undefined;
}

@Component({
	selector: 'app-live-game-list',
	templateUrl: './live-game-list.component.html',
	styleUrl: './live-game-list.component.scss',
	imports: [AvatarComponent, PanelComponent, RouterLinkDirective, TimeControlComponent, I18nPipe],
})
export class LiveGameListComponent {
	protected readonly I18n = I18n;

	private readonly store = inject(LiveGameStore);
	private readonly unansweredPlay = inject(UnansweredPlayStore);
	private readonly session = inject(SessionStore);
	private readonly dates = inject(GameDateService);

	readonly rows = computed<readonly LiveGameItem[]>(() => {
		const games = this.store.shown();
		const userUuid = this.session.user()?.uuid ?? playerIn(games);

		return mostUrgentFirst(games, userUuid).flatMap((game) => rowOf(game, userUuid));
	});

	isUnanswered({ uuid }: LiveGameItem): boolean {
		return this.unansweredPlay.moves().has(uuid);
	}

	copyDate({ savedAt }: LiveGameItem): string | undefined {
		return undefined === savedAt || !this.store.isOutdated()
			? undefined
			: this.dates.moment(savedAt);
	}

	link(uuid: string): string {
		return `/play/game/${uuid}`;
	}
}

function playerIn(games: readonly ShownLiveGame[]): string | undefined {
	const [copy] = games.filter((game) => 'savedAt' in game);

	return undefined === copy ? undefined : copy[copy.playerColor]?.uuid;
}

function rowOf(game: ShownLiveGame, userUuid: string | undefined): readonly LiveGameItem[] {
	const rival = 'white' === colorIn(game, userUuid) ? game.black : game.white;

	if (null === rival) {
		return [];
	}

	const { uuid, timeControl } = game;
	const { username } = rival;
	const isMyTurn = isTurnOf(game, userUuid);

	return [
		{
			uuid,
			rivalUuid: rival.uuid,
			username,
			timeControl,
			turn: isMyTurn
				? i18nRef(I18n.match.YOUR_MOVE)
				: i18nRef(I18n.match.LIVE_RIVAL_TURN, { username }),
			isMyTurn,
			savedAt: 'savedAt' in game ? game.savedAt : undefined,
		},
	];
}
