import { Component, computed, inject } from '@angular/core';

import { StaticChessBoardComponent } from '@app/component/static-chess-board/static-chess-board.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { VISIBILITY_LABEL } from '@app/definition/visibility.constant';
import { I18n, i18nRef, provideI18nScope } from '@app/i18n';
import { LineagePathComponent } from '@app/page/play/component/lineage-path/lineage-path.component';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { injectResolvedPosition } from '@app/page/play/service/position.resolver';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LanguageService } from '@app/service/language.service';
import { LineageMapper } from '@app/util/lineage-mapper';

@Component({
	templateUrl: './play-position.page.html',
	styleUrl: './play-position.page.scss',
	imports: [StaticChessBoardComponent, LineagePathComponent, I18nPipe],
	providers: [provideI18nScope('match')],
})
export class PlayPositionPage {
	protected readonly I18n = I18n;

	readonly names = inject(PlayerNameService);

	private readonly opened = injectResolvedPosition();
	private readonly language = inject(LanguageService);

	readonly position =
		'own' === this.opened.kind
			? LineageMapper.ofPositionRow(this.opened.position)
			: LineageMapper.ofPositionDetail(this.opened.position);

	readonly via = 'seen' === this.opened.kind ? this.opened.via : undefined;

	readonly visibility = this.describeVisibility();

	readonly date = computed(() =>
		new Intl.DateTimeFormat(this.language.selectedLanguage(), { dateStyle: 'medium' }).format(
			this.position.createdAt,
		),
	);

	private describeVisibility(): TranslationRef | undefined {
		if ('seen' === this.opened.kind) {
			return undefined;
		}

		const { visibility } = this.opened.position;

		return i18nRef(
			null === visibility ? I18n.match.VISIBILITY_PROFILE : VISIBILITY_LABEL[visibility],
		);
	}
}
