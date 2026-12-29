import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import type { LineageEntity } from '@chesspecker/api-definitions';

import { PanelComponent } from '@app/component/panel/panel.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { GameView, LineagePath, LineageStep } from '@app/definition/lineage.type';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n } from '@app/i18n';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { neutralOutcome } from '@app/page/play/store/game-summary';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LanguageService } from '@app/service/language.service';
import { GetLineageUseCase } from '@app/use-case/get-lineage.use-case';

const NO_PATH: LineagePath = { steps: [], isCut: false, hasMore: false };

@Component({
	selector: 'app-lineage-path',
	templateUrl: './lineage-path.component.html',
	imports: [PanelComponent, RouterLinkDirective, I18nPipe],
})
export class LineagePathComponent implements OnInit {
	protected readonly I18n = I18n;

	readonly entity = input.required<LineageEntity>();
	readonly uuid = input.required<string>();
	readonly via = input<string>();

	readonly loaded = output<LineagePath>();

	readonly names = inject(PlayerNameService);

	private readonly getLineageUseCase = inject(GetLineageUseCase);
	private readonly language = inject(LanguageService);

	private readonly path = signal(NO_PATH);

	private readonly formatter = computed(
		() => new Intl.DateTimeFormat(this.language.selectedLanguage(), { dateStyle: 'medium' }),
	);

	readonly steps = computed(() => (1 < this.path().steps.length ? this.path().steps : []));

	readonly note = computed<string | undefined>(() => {
		const { steps, isCut, hasMore } = this.path();
		const last = steps.at(-1);

		if (isCut) {
			return I18n.match.LINEAGE_CUT;
		}

		if (hasMore) {
			return I18n.match.LINEAGE_MORE;
		}

		if ('position' !== last?.entity) {
			return undefined;
		}

		if (last.isLinked) {
			return I18n.match.LINEAGE_SOURCE_GONE;
		}

		return 1 === steps.length ? I18n.match.POSITION_UNLINKED : undefined;
	});

	ngOnInit(): void {
		void this.load();
	}

	link(step: LineageStep): string {
		return 'game' === step.entity ? `/play/game/${step.uuid}` : `/play/positions/${step.uuid}`;
	}

	viaOf(step: LineageStep): Record<string, string> {
		return undefined === step.via ? {} : { via: step.via };
	}

	outcome(game: GameView): TranslationRef {
		return neutralOutcome(game);
	}

	date(step: LineageStep): string {
		return this.formatter().format(step.createdAt);
	}

	private async load(): Promise<void> {
		const via = this.via();

		const path = await this.getLineageUseCase
			.execute({
				entity: this.entity(),
				uuid: this.uuid(),
				...(undefined === via ? {} : { via }),
			})
			.catch(() => ({ ...NO_PATH, isCut: true }));

		this.path.set(path);
		this.loaded.emit(path);
	}
}
