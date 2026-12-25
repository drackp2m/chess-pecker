import { Injectable, computed, inject } from '@angular/core';
import type { PieceColor } from '@chesspecker/chess';

import { injectResolvedGame } from '@app/page/play/service/game.resolver';
import { oppositeOf } from '@app/page/play/store/live-match';
import { MatchStore } from '@app/page/play/store/match.store';
import { SeatedPlayer, stillGameOf, stillTime } from '@app/page/play/store/seated-player';

@Injectable()
export class RecordedClockService {
	private readonly store = inject(MatchStore);
	private readonly opened = injectResolvedGame();
	private readonly game = stillGameOf(this.opened);

	readonly top = computed(() => this.playerOf(oppositeOf(this.store.orientation())));

	readonly bottom = computed(() => this.playerOf(this.store.orientation()));

	private playerOf(color: PieceColor): SeatedPlayer | undefined {
		const player = 'seen' === this.opened.kind ? this.opened.game[color] : undefined;

		if (undefined === this.game || 'user' !== player?.kind) {
			return undefined;
		}

		return {
			user: player.user,
			time: stillTime(this.game, color, this.store.cursor()),
			isRunning: false,
			presence: 'here',
		};
	}
}
