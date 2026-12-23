import { Component, computed, inject, input, signal } from '@angular/core';
import { DEFAULT_VISIBILITY, MAX_POSITION_TITLE, VISIBILITIES } from '@chesspecker/api-definitions';
import type { Visibility } from '@chesspecker/api-definitions';

import type { TranslationRef } from '@app/definition/i18n.type';
import { VISIBILITY_LABEL } from '@app/definition/visibility.constant';
import { ButtonDirective } from '@app/directive/button.directive';
import { InputDirective } from '@app/directive/input.directive';
import { RadioCheckboxDirective } from '@app/directive/radio-checkbox/radio-checkbox.directive';
import { I18n, i18nRef } from '@app/i18n';
import { Modal } from '@app/model/modal.model';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { I18nService } from '@app/service/i18n.service';
import { SessionStore } from '@app/store/session.store';

export interface SavePositionChoice {
	readonly title: string;
	readonly isLinked: boolean;
	readonly visibility: Visibility | null;
}

@Component({
	selector: 'app-save-position-modal',
	templateUrl: './save-position-modal.component.html',
	imports: [ButtonDirective, InputDirective, RadioCheckboxDirective, I18nPipe],
})
export class SavePositionModalComponent extends Modal<SavePositionChoice | null> {
	protected readonly I18n = I18n;

	readonly visibilities = VISIBILITIES;
	readonly visibilityLabel = VISIBILITY_LABEL;
	readonly maxTitle = MAX_POSITION_TITLE;

	readonly hasSource = input(false);
	readonly isExplored = input(false);

	private readonly i18n = inject(I18nService);
	private readonly session = inject(SessionStore);

	readonly TITLE = this.i18n.translate(I18n.match.SAVE_POSITION);

	readonly title = signal('');
	readonly visibility = signal<Visibility | null>(null);

	private readonly isLinkWanted = signal(true);

	readonly isLinked = computed(() => this.hasSource() && this.isLinkWanted());

	readonly profileLabel = computed<TranslationRef>(() => {
		const level = this.session.isAnonymous()
			? DEFAULT_VISIBILITY
			: this.session.user()?.positionVisibility;

		return undefined === level
			? i18nRef(I18n.match.VISIBILITY_PROFILE)
			: i18nRef(I18n.match.VISIBILITY_PROFILE_LEVEL, { level });
	});

	updateTitle(event: Event): void {
		this.title.set((event.target as HTMLInputElement).value);
	}

	toggleLink(event: Event): void {
		this.isLinkWanted.set((event.target as HTMLInputElement).checked);
	}

	selectVisibility(visibility: Visibility | null): void {
		this.visibility.set(visibility);
	}

	confirm(): void {
		this.close({
			title: this.title().trim(),
			isLinked: this.isLinked(),
			visibility: this.visibility(),
		});
	}

	dismiss(): void {
		this.close(null);
	}
}
