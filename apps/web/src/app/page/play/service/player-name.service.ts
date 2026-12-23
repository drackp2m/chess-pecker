import { Injectable, inject } from '@angular/core';

import { GameView, PersonView } from '@app/definition/lineage.type';
import { I18n } from '@app/i18n';
import { I18nService } from '@app/service/i18n.service';
import { SessionStore } from '@app/store/session.store';

const UNKNOWN = '?';

@Injectable({
	providedIn: 'root',
})
export class PlayerNameService {
	private readonly i18n = inject(I18nService);
	private readonly session = inject(SessionStore);

	person(person: PersonView): string {
		switch (person.kind) {
			case 'self':
				return this.i18n.translate(I18n.match.PLAYER_YOU);
			case 'anonymous':
				return this.i18n.translate(I18n.match.PLAYER_ANONYMOUS);
			case 'user':
				return person.user.uuid === this.session.user()?.uuid
					? this.i18n.translate(I18n.match.PLAYER_YOU)
					: person.user.username;
		}
	}

	versus(game: GameView): string {
		return this.i18n.translate(I18n.match.VERSUS, {
			white: this.player(game, 'white'),
			black: this.player(game, 'black'),
		});
	}

	written(game: GameView, color: 'white' | 'black'): string {
		const player = game[color];

		switch (player.kind) {
			case 'self':
				return this.session.user()?.username ?? UNKNOWN;
			case 'user':
				return player.user.username;
			default:
				return this.player(game, color);
		}
	}

	private player(game: GameView, color: 'white' | 'black'): string {
		const player = game[color];

		return 'label' === player.kind ? (player.label ?? this.unlabelled(game)) : this.person(player);
	}

	private unlabelled(game: GameView): string {
		if ('local' === game.kind) {
			return this.i18n.translate(I18n.match.PLAYER_GUEST);
		}

		if ('engine' !== game.kind) {
			return UNKNOWN;
		}

		return 'stockfish' === game.opponentModel
			? ['Stockfish 18 Lite', game.stockfishElo].filter((part) => undefined !== part).join(' · ')
			: this.i18n.translate(I18n.match.LEGACY_ENGINE);
	}
}
