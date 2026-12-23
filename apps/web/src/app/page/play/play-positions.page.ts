import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { StaticChessBoardComponent } from '@app/component/static-chess-board/static-chess-board.component';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { PositionRepository } from '@app/repository/position.repository';
import { LanguageService } from '@app/service/language.service';
import { PageLoadStore } from '@app/store/page-load.store';

@Component({
	templateUrl: './play-positions.page.html',
	styleUrl: './play-positions.page.scss',
	imports: [StaticChessBoardComponent, ButtonDirective, RouterLinkDirective, I18nPipe],
	providers: [provideI18nScope('match')],
})
export class PlayPositionsPage implements OnInit {
	protected readonly I18n = I18n;

	private readonly repository = inject(PositionRepository);
	private readonly language = inject(LanguageService);
	private readonly pageLoad = inject(PageLoadStore);

	private readonly formatter = computed(
		() => new Intl.DateTimeFormat(this.language.selectedLanguage(), { dateStyle: 'medium' }),
	);

	readonly positions = signal<readonly PositionRow[]>([]);

	readonly isLoaded = signal(false);

	ngOnInit(): void {
		void this.pageLoad.track(this.load());
	}

	link(position: PositionRow): string {
		return `/play/positions/${position.uuid}`;
	}

	date(position: PositionRow): string {
		return this.formatter().format(position.createdAt);
	}

	private async load(): Promise<void> {
		const positions = await this.repository.list('position').catch(() => []);

		this.positions.set(
			[...positions].sort(
				(first, second) => second.createdAt.getTime() - first.createdAt.getTime(),
			),
		);
		this.isLoaded.set(true);
	}
}
