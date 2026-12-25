import { Component, computed, inject } from '@angular/core';
import type { LiveGame } from '@chesspecker/api-definitions';

import { AvatarComponent } from '@app/component/avatar/avatar.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, i18nRef } from '@app/i18n';
import { TimeControlComponent } from '@app/page/play/component/time-control/time-control.component';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LiveGameStore } from '@app/store/live-game.store';
import { SessionStore } from '@app/store/session.store';
import { colorIn, isTurnOf, mostUrgentFirst } from '@app/util/live-game-turn';

interface LiveGameRow {
	readonly uuid: string;
	readonly rivalUuid: string;
	readonly username: string;
	readonly timeControl: string;
	readonly turn: TranslationRef;
	readonly isMyTurn: boolean;
}

@Component({
	selector: 'app-live-game-list',
	templateUrl: './live-game-list.component.html',
	styleUrl: './live-game-list.component.scss',
	imports: [AvatarComponent, RouterLinkDirective, TimeControlComponent, I18nPipe],
})
export class LiveGameListComponent {
	protected readonly I18n = I18n;

	private readonly store = inject(LiveGameStore);
	private readonly session = inject(SessionStore);

	readonly rows = computed<readonly LiveGameRow[]>(() => {
		const userUuid = this.session.user()?.uuid;

		return mostUrgentFirst(this.store.games(), userUuid).flatMap((game) => rowOf(game, userUuid));
	});

	link(uuid: string): string {
		return `/play/game/${uuid}`;
	}
}

function rowOf(game: LiveGame, userUuid: string | undefined): readonly LiveGameRow[] {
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
		},
	];
}
