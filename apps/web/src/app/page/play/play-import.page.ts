import { Component, computed, inject, signal } from '@angular/core';
import { ChessFen } from '@chesspecker/chess';

import { NoticeComponent } from '@app/component/notice/notice.component';
import { PanelComponent } from '@app/component/panel/panel.component';
import { ProgressBarComponent } from '@app/component/progress-bar/progress-bar.component';
import { IMPORT_SCOPES, ImportScope, KeyHeader } from '@app/definition/game-import.type';
import { ButtonDirective } from '@app/directive/button.directive';
import { InputDirective } from '@app/directive/input.directive';
import { RadioCheckboxDirective } from '@app/directive/radio-checkbox/radio-checkbox.directive';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { SelectDirective } from '@app/directive/select/select.directive';
import { TextareaDirective } from '@app/directive/textarea.directive';
import { I18n, provideI18nScope } from '@app/i18n';
import { PositionSaverService } from '@app/page/play/service/position-saver.service';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { LanguageService } from '@app/service/language.service';
import { GameImportStore } from '@app/store/game-import.store';

const MAX_SHOWN_FAILURES = 50;

@Component({
	templateUrl: './play-import.page.html',
	imports: [
		NoticeComponent,
		PanelComponent,
		ProgressBarComponent,
		ButtonDirective,
		InputDirective,
		RadioCheckboxDirective,
		RouterLinkDirective,
		SelectDirective,
		TextareaDirective,
		I18nPipe,
	],
	providers: [provideI18nScope('match')],
})
export class PlayImportPage {
	protected readonly I18n = I18n;

	readonly store = inject(GameImportStore);

	private readonly positionSaver = inject(PositionSaverService);
	private readonly language = inject(LanguageService);

	readonly scopes = IMPORT_SCOPES;

	readonly scopeLabel = {
		all: I18n.match.IMPORT_ALL,
		first: I18n.match.IMPORT_FIRST,
		last: I18n.match.IMPORT_LAST,
	} as const satisfies Record<ImportScope, string>;

	readonly gapLabel = {
		Date: I18n.match.IMPORT_GAP_DATE,
		White: I18n.match.IMPORT_GAP_WHITE,
		Black: I18n.match.IMPORT_GAP_BLACK,
	} as const satisfies Record<KeyHeader, string>;

	readonly failureLabel = {
		'illegal-move': I18n.match.IMPORT_FAILURE_MOVE,
		'invalid-fen': I18n.match.IMPORT_FAILURE_FEN,
	} as const;

	readonly draft = signal('');

	readonly shownFailures = computed(() => this.store.failures().slice(0, MAX_SHOWN_FAILURES));

	readonly hiddenFailures = computed(
		() => this.store.failures().length - this.shownFailures().length,
	);

	readonly progress = computed(() => {
		const formatter = new Intl.NumberFormat(this.language.selectedLanguage());

		return {
			read: formatter.format(this.store.read()),
			total: formatter.format(this.store.total()),
		};
	});

	readonly isCapped = computed(() => {
		const analysis = this.store.analysis();

		return null !== analysis && analysis.room < analysis.fresh.length;
	});

	updateDraft(event: Event): void {
		this.draft.set((event.target as HTMLTextAreaElement).value);
	}

	async readDraft(): Promise<void> {
		const text = this.draft().trim();

		if (ChessFen.isValid(text)) {
			this.store.reset();
			await this.positionSaver.ask({ fen: ChessFen.serialize(ChessFen.parse(text)) });

			return;
		}

		await this.store.openText(text);
	}

	async readFile(event: Event): Promise<void> {
		const input = event.target as HTMLInputElement;
		const file = input.files?.[0];

		if (undefined !== file) {
			await this.store.openFile(file);
			input.value = '';
		}
	}

	chooseFallback(header: KeyHeader, event: Event): void {
		this.store.chooseFallback(header, (event.target as HTMLSelectElement).value);
	}

	updateCount(event: Event): void {
		this.store.setCount((event.target as HTMLInputElement).valueAsNumber);
	}

	importAgain(): void {
		this.draft.set('');
		this.store.reset();
	}
}
