import { NgTemplateOutlet } from '@angular/common';
import { Component, TemplateRef, computed, inject, input } from '@angular/core';

import { StaticChessBoardComponent } from '@app/component/static-chess-board/static-chess-board.component';
import type { PositionView } from '@app/definition/lineage.type';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LanguageService } from '@app/service/language.service';

export type PositionCard = Pick<PositionView, 'uuid' | 'fen' | 'title' | 'createdAt'>;

@Component({
	selector: 'app-position-grid',
	templateUrl: './position-grid.component.html',
	styleUrl: './position-grid.component.scss',
	imports: [NgTemplateOutlet, StaticChessBoardComponent, RouterLinkDirective, I18nPipe],
})
export class PositionGridComponent<T extends PositionCard = PositionCard> {
	protected readonly I18n = I18n;

	readonly positions = input.required<readonly T[]>();
	readonly footer = input<TemplateRef<{ $implicit: T }>>();

	private readonly language = inject(LanguageService);

	private readonly formatter = computed(
		() => new Intl.DateTimeFormat(this.language.selectedLanguage(), { dateStyle: 'medium' }),
	);

	link(position: PositionCard): string {
		return `/play/positions/${position.uuid}`;
	}

	date(position: PositionCard): string {
		return this.formatter().format(position.createdAt);
	}
}
