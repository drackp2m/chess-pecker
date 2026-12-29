import { Component, OnInit, inject, signal } from '@angular/core';
import type { ProfileVisibility, Visibility } from '@chesspecker/api-definitions';

import { PanelComponent } from '@app/component/panel/panel.component';
import { VisibilityPickerComponent } from '@app/component/visibility-picker/visibility-picker.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { RouterLinkDirective } from '@app/directive/router-link.directive';
import { I18n, i18nRef } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { SessionStore } from '@app/store/session.store';
import {
	CountVisibilityExceptionsUseCase,
	VisibilityExceptionCount,
} from '@app/use-case/count-visibility-exceptions.use-case';
import { UpdateProfileVisibilityUseCase } from '@app/use-case/update-profile-visibility.use-case';
import { HttpError } from '@app/util/http-error';
import { QueuedChoice } from '@app/util/queued-choice';

type PrivacyEntity = keyof VisibilityExceptionCount;

interface PrivacySetting {
	readonly entity: PrivacyEntity;
	readonly title: string;
	readonly nobodyHint: string;
	readonly choice: QueuedChoice<Visibility | undefined>;
}

interface PrivacyFeedback {
	readonly entity: PrivacyEntity;
	readonly isError: boolean;
	readonly message: TranslationRef;
}

@Component({
	selector: 'app-profile-privacy',
	templateUrl: './profile-privacy.component.html',
	imports: [PanelComponent, VisibilityPickerComponent, RouterLinkDirective, I18nPipe],
})
export class ProfilePrivacyComponent implements OnInit {
	protected readonly I18n = I18n;

	private readonly session = inject(SessionStore);
	private readonly updateProfileVisibilityUseCase = inject(UpdateProfileVisibilityUseCase);
	private readonly countVisibilityExceptionsUseCase = inject(CountVisibilityExceptionsUseCase);

	readonly settings: readonly PrivacySetting[] = [
		{
			entity: 'game',
			title: I18n.profile.GAMES_VISIBILITY,
			nobodyHint: I18n.profile.GAMES_VISIBILITY_NOBODY_HINT,
			choice: this.choiceOf('gameVisibility'),
		},
		{
			entity: 'position',
			title: I18n.profile.POSITIONS_VISIBILITY,
			nobodyHint: I18n.profile.POSITIONS_VISIBILITY_NOBODY_HINT,
			choice: this.choiceOf('positionVisibility'),
		},
	];

	readonly feedback = signal<PrivacyFeedback | null>(null);

	readonly exceptions = signal<VisibilityExceptionCount | null>(null);

	ngOnInit(): void {
		void this.count();
	}

	pick(setting: PrivacySetting, visibility: Visibility | null): void {
		if (null !== visibility) {
			void this.save(setting, visibility);
		}
	}

	private async count(): Promise<void> {
		this.exceptions.set(await this.countVisibilityExceptionsUseCase.execute());
	}

	private async save({ entity, choice }: PrivacySetting, visibility: Visibility): Promise<void> {
		this.feedback.set(null);

		try {
			await choice.choose(visibility);
			this.feedback.set({
				entity,
				isError: false,
				message: i18nRef(I18n.profile.VISIBILITY_SAVED),
			});
		} catch (error: unknown) {
			this.feedback.set({
				entity,
				isError: true,
				message: HttpError.toRef(error, i18nRef(I18n.profile.VISIBILITY_SAVE_ERROR)),
			});
		}
	}

	private choiceOf(field: keyof ProfileVisibility): QueuedChoice<Visibility | undefined> {
		return new QueuedChoice(this.session.user()?.[field], (visibility) =>
			this.updateProfileVisibilityUseCase.execute({ [field]: visibility }),
		);
	}
}
