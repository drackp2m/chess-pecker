import { Component, effect, inject, input, signal, untracked } from '@angular/core';
import type { Visibility } from '@chesspecker/api-definitions';

import { PanelComponent } from '@app/component/panel/panel.component';
import { VisibilityPickerComponent } from '@app/component/visibility-picker/visibility-picker.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { I18nPipe } from '@app/pipe/i18n.pipe';
import { SessionStore } from '@app/store/session.store';
import { SyncStore } from '@app/store/sync.store';
import { GetGameVisibilityUseCase } from '@app/use-case/get-game-visibility.use-case';
import { UpdateGameVisibilityUseCase } from '@app/use-case/update-game-visibility.use-case';
import { HttpError } from '@app/util/http-error';
import { QueuedChoice } from '@app/util/queued-choice';

@Component({
	selector: 'app-game-visibility',
	templateUrl: './game-visibility.component.html',
	imports: [PanelComponent, VisibilityPickerComponent, I18nPipe],
})
export class GameVisibilityComponent {
	protected readonly I18n = I18n;

	readonly uuid = input.required<string>();

	private readonly getGameVisibilityUseCase = inject(GetGameVisibilityUseCase);
	private readonly updateGameVisibilityUseCase = inject(UpdateGameVisibilityUseCase);
	private readonly session = inject(SessionStore);
	private readonly syncStore = inject(SyncStore);

	readonly choice = signal<QueuedChoice<Visibility | null> | undefined>(undefined);

	readonly isWaiting = signal(false);

	readonly error = signal<TranslationRef | null>(null);

	constructor() {
		effect(() => {
			const uuid = this.uuid();

			this.syncStore.pending();

			if (this.session.isAuthenticated() && !this.syncStore.isSyncing()) {
				untracked(() => {
					void this.load(uuid);
				});
			}
		});
	}

	pick(visibility: Visibility | null): void {
		void this.save(visibility);
	}

	private async load(uuid: string): Promise<void> {
		if (undefined !== this.choice()) {
			return;
		}

		const own = await this.getGameVisibilityUseCase.execute(uuid);

		this.isWaiting.set('waiting' === own.kind);

		if ('ready' === own.kind && undefined === this.choice()) {
			this.choice.set(
				new QueuedChoice(own.visibility, (visibility) =>
					this.updateGameVisibilityUseCase.execute(uuid, visibility),
				),
			);
		}
	}

	private async save(visibility: Visibility | null): Promise<void> {
		this.error.set(null);

		try {
			await this.choice()?.choose(visibility);
		} catch (error: unknown) {
			this.error.set(HttpError.toRef(error, i18nRef(I18n.match.VISIBILITY_SAVE_ERROR)));
		}
	}
}
