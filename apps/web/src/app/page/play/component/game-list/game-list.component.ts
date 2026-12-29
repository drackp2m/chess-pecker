import { Component, inject, input } from '@angular/core';
import { ChessRecord } from '@chesspecker/chess';

import { BadgeComponent } from '@app/component/badge/badge.component';
import { ChessPieceComponent } from '@app/component/chess-piece/chess-piece.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n } from '@app/i18n';
import { TimeControlComponent } from '@app/page/play/component/time-control/time-control.component';
import { GameDateService } from '@app/page/play/service/game-date.service';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { ListedGame, headersOf, outcomeLabel } from '@app/page/play/store/game-summary';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { FriendGameRow } from '@app/repository/definition/friend-game-schema.interface';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { LineageMapper } from '@app/util/lineage-mapper';

@Component({
	selector: 'app-game-list',
	templateUrl: './game-list.component.html',
	styleUrl: './game-list.component.scss',
	imports: [
		BadgeComponent,
		ChessPieceComponent,
		RouterLinkDirective,
		TimeControlComponent,
		I18nPipe,
	],
})
export class GameListComponent {
	protected readonly I18n = I18n;

	readonly games = input.required<readonly ListedGame[]>();

	private readonly dates = inject(GameDateService);
	private readonly names = inject(PlayerNameService);

	link(game: ListedGame): string {
		return `/play/game/${game.uuid}`;
	}

	outcome(game: ListedGame): TranslationRef {
		return outcomeLabel(game);
	}

	versus(game: GameRow): string {
		return this.names.versus(LineageMapper.ofGameRow(game));
	}

	rival({ playerColor, white, black }: FriendGameRow): string {
		const user = 'white' === playerColor ? black : white;

		return user?.username ?? this.names.person({ kind: 'anonymous' });
	}

	moveCount(game: ListedGame): number {
		return ChessRecord.plies(game.record);
	}

	date(game: ListedGame): string {
		return this.dates.describe(headersOf(game), game.updatedAt);
	}
}
