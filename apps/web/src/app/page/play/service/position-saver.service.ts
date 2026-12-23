import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { I18n, i18nRef } from '@app/i18n';
import {
	SavePositionChoice,
	SavePositionModalComponent,
} from '@app/page/play/component/save-position-modal/save-position-modal.component';
import { NotificationService } from '@app/service/notification.service';
import { ModalStore } from '@app/store/modal.store';
import { SyncStore } from '@app/store/sync.store';
import { PositionSource, SavePositionUseCase } from '@app/use-case/save-position.use-case';

export interface ShownPosition {
	readonly fen: string;
	readonly source?: PositionSource;
}

@Injectable({
	providedIn: 'root',
})
export class PositionSaverService {
	private readonly modalStore = inject(ModalStore);
	private readonly savePositionUseCase = inject(SavePositionUseCase);
	private readonly notificationService = inject(NotificationService);
	private readonly syncStore = inject(SyncStore);
	private readonly router = inject(Router);

	async ask(shown: ShownPosition): Promise<void> {
		const modal = await this.modalStore.open(SavePositionModalComponent);

		modal.setInput('hasSource', undefined !== shown.source);
		modal.setInput('isExplored', 0 < (shown.source?.moves.length ?? 0));

		const choice = await firstValueFrom(modal.instance.onClose$);

		if (null !== choice) {
			await this.save(shown, choice);
		}
	}

	private async save(shown: ShownPosition, choice: SavePositionChoice): Promise<void> {
		const { fen, source } = shown;
		const { title, visibility } = choice;

		try {
			const position = await this.savePositionUseCase.execute({
				fen,
				title,
				visibility,
				...(choice.isLinked && undefined !== source ? { source } : {}),
			});

			this.announce(position.uuid);
		} catch {
			this.notificationService.notify(i18nRef(I18n.match.POSITION_SAVE_ERROR));

			return;
		}

		void this.syncStore.push();
	}

	private announce(uuid: string): void {
		this.notificationService.notify(i18nRef(I18n.match.POSITION_SAVED), {
			action: {
				label: i18nRef(I18n.match.VIEW_POSITION),
				callback: () => {
					void this.router.navigateByUrl(`/play/positions/${uuid}`);
				},
			},
		});
	}
}
