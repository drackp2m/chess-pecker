import { Component, booleanAttribute, computed, inject, input, output } from '@angular/core';
import { DEFAULT_VISIBILITY, VISIBILITIES } from '@chesspecker/api-definitions';
import type { Visibility } from '@chesspecker/api-definitions';

import type { TranslationRef } from '@app/definition/i18n.type';
import { VISIBILITY_LABEL } from '@app/definition/visibility.constant';
import { RadioCheckboxDirective } from '@app/directive/radio-checkbox/radio-checkbox.directive';
import { I18n, i18nRef } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { SessionStore } from '@app/store/session.store';

let nextPickerId = 0;

@Component({
	selector: 'app-visibility-picker',
	templateUrl: './visibility-picker.component.html',
	imports: [RadioCheckboxDirective, I18nPipe],
})
export class VisibilityPickerComponent {
	readonly entity = input.required<'game' | 'position'>();
	readonly label = input.required<string>();
	readonly nobodyHint = input.required<string>();
	readonly value = input.required<Visibility | null | undefined>();
	readonly canInherit = input(false, { transform: booleanAttribute });

	readonly picked = output<Visibility | null>();

	readonly name = `app-visibility-${(nextPickerId++).toString()}`;
	readonly visibilities = VISIBILITIES;
	readonly visibilityLabel = VISIBILITY_LABEL;

	private readonly session = inject(SessionStore);

	readonly profileLabel = computed<TranslationRef>(() => {
		const level = this.session.isAnonymous() ? DEFAULT_VISIBILITY : this.profileLevel();

		return undefined === level
			? i18nRef(I18n.match.VISIBILITY_PROFILE)
			: i18nRef(I18n.match.VISIBILITY_PROFILE_LEVEL, { level });
	});

	private profileLevel(): Visibility | undefined {
		const user = this.session.user();

		return 'game' === this.entity() ? user?.gameVisibility : user?.positionVisibility;
	}
}
