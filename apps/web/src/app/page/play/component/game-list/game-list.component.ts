import { Component, computed, inject, input } from '@angular/core';
import { ChessGameRecord } from '@chesspecker/chess';

import { ChessPieceComponent } from '@app/component/chess-piece/chess-piece.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n } from '@app/i18n';
import { outcomeLabel } from '@app/page/play/store/game-summary';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { LanguageService } from '@app/service/language.service';

@Component({
	selector: 'app-game-list',
	templateUrl: './game-list.component.html',
	styleUrl: './game-list.component.scss',
	imports: [ChessPieceComponent, RouterLinkDirective, I18nPipe],
})
export class GameListComponent {
	protected readonly I18n = I18n;

	readonly games = input.required<readonly GameRow[]>();

	private readonly language = inject(LanguageService);

	private readonly formatter = computed(
		() => new Intl.DateTimeFormat(this.language.selectedLanguage(), { dateStyle: 'medium' }),
	);

	link(game: GameRow): string {
		return `/play/game/${game.uuid}`;
	}

	outcome(game: GameRow): TranslationRef {
		return outcomeLabel(game);
	}

	moveCount(game: GameRow): number {
		return ChessGameRecord.plies(game.record);
	}

	date(game: GameRow): string {
		return this.formatter().format(game.updatedAt);
	}
}
