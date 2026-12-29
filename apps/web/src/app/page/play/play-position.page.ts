import { Component, computed, inject, signal } from '@angular/core';
import type { Visibility } from '@chesspecker/api-definitions';

import { PanelComponent } from '@app/component/panel/panel.component';
import { StaticChessBoardComponent } from '@app/component/static-chess-board/static-chess-board.component';
import { VisibilityPickerComponent } from '@app/component/visibility-picker/visibility-picker.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import type { LineagePath } from '@app/definition/lineage.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, i18nRef, provideI18nScope } from '@app/i18n';
import { LineagePathComponent } from '@app/page/play/component/lineage-path/lineage-path.component';
import { PgnExporterService } from '@app/page/play/service/pgn-exporter.service';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { injectResolvedPosition } from '@app/page/play/service/position.resolver';
import { isOverFen } from '@app/page/play/store/game-setup';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LanguageService } from '@app/service/language.service';
import { UpdatePositionVisibilityUseCase } from '@app/use-case/update-position-visibility.use-case';
import { LineageMapper } from '@app/util/lineage-mapper';
import { QueuedChoice } from '@app/util/queued-choice';

@Component({
	templateUrl: './play-position.page.html',
	styleUrl: './play-position.page.scss',
	imports: [
		PanelComponent,
		StaticChessBoardComponent,
		VisibilityPickerComponent,
		LineagePathComponent,
		ButtonDirective,
		RouterLinkDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('match')],
})
export class PlayPositionPage {
	protected readonly I18n = I18n;

	readonly names = inject(PlayerNameService);

	private readonly opened = injectResolvedPosition();
	private readonly language = inject(LanguageService);
	private readonly exporter = inject(PgnExporterService);
	private readonly updatePositionVisibilityUseCase = inject(UpdatePositionVisibilityUseCase);

	readonly position =
		'own' === this.opened.kind
			? LineageMapper.ofPositionRow(this.opened.position)
			: LineageMapper.ofPositionDetail(this.opened.position);

	readonly via = 'seen' === this.opened.kind ? this.opened.via : undefined;

	readonly canPlay = 'anonymous' !== this.position.owner.kind && !isOverFen(this.position.fen);

	readonly hasGame = signal(false);

	readonly isExporting = signal(false);

	readonly visibility = this.chooseVisibility();

	readonly visibilityError = signal<TranslationRef | null>(null);

	readonly date = computed(() =>
		new Intl.DateTimeFormat(this.language.selectedLanguage(), { dateStyle: 'medium' }).format(
			this.position.createdAt,
		),
	);

	readPath({ steps }: LineagePath): void {
		this.hasGame.set('game' === steps[1]?.entity);
	}

	copyFen(): void {
		void this.exporter.copyFen(this.position.fen);
	}

	exportPgn(): void {
		this.exporter.downloadPosition(this.position);
	}

	async exportWithGame(): Promise<void> {
		this.isExporting.set(true);
		await this.exporter.downloadWithGame(this.opened);
		this.isExporting.set(false);
	}

	pickVisibility(visibility: Visibility | null): void {
		void this.saveVisibility(visibility);
	}

	private async saveVisibility(visibility: Visibility | null): Promise<void> {
		this.visibilityError.set(null);

		try {
			await this.visibility?.choose(visibility);
		} catch {
			this.visibilityError.set(i18nRef(I18n.match.VISIBILITY_SAVE_ERROR));
		}
	}

	private chooseVisibility(): QueuedChoice<Visibility | null> | undefined {
		if ('seen' === this.opened.kind) {
			return undefined;
		}

		const { uuid, visibility } = this.opened.position;

		return new QueuedChoice(visibility, (level) =>
			this.updatePositionVisibilityUseCase.execute(uuid, level),
		);
	}
}
