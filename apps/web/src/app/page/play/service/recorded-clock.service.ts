import { Injectable, computed, inject } from '@angular/core';
import type { PieceColor } from '@chesspecker/chess';

import { injectResolvedGame } from '@app/page/play/service/game.resolver';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { oppositeOf } from '@app/page/play/store/live-match';
import { MatchStore } from '@app/page/play/store/match.store';
import { SeatedPlayer, stillGameOf, stillTime } from '@app/page/play/store/seated-player';
import { LineageMapper } from '@app/util/lineage-mapper';

@Injectable()
export class RecordedClockService {
	private readonly store = inject(MatchStore);
	private readonly names = inject(PlayerNameService);
	private readonly opened = injectResolvedGame();
	private readonly game = stillGameOf(this.opened);
	private readonly view =
		'own' === this.opened.kind
			? LineageMapper.ofGameRow(this.opened.game)
			: LineageMapper.ofGameDetail(this.opened.game);

	readonly top = computed(() => this.playerOf(oppositeOf(this.store.orientation())));

	readonly bottom = computed(() => this.playerOf(this.store.orientation()));

	private playerOf(color: PieceColor): SeatedPlayer | undefined {
		if (undefined === this.game) {
			return undefined;
		}

		const player = this.view[color];

		return {
			name: this.names.written(this.view, color),
			user: 'user' === player.kind ? player.user : undefined,
			time: stillTime(this.game, color, this.store.cursor()),
			isRunning: false,
			presence: 'here',
		};
	}
}
