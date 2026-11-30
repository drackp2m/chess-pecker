import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import {
	DiscardAction,
	DiscardLocalDataModalComponent,
} from '@app/component/discard-local-data-modal/discard-local-data-modal.component';
import { LocalOwner } from '@app/definition/model/setting/local-owner.type';
import { ModalStore } from '@app/store/modal.store';
import { HasUnsavedWorkUseCase } from '@app/use-case/has-unsaved-work.use-case';

export interface DiscardContext {
	readonly action: DiscardAction;
	readonly owner: LocalOwner | undefined;
}

@Injectable({
	providedIn: 'root',
})
export class ConfirmLocalDataDiscardUseCase {
	private readonly hasUnsavedWorkUseCase = inject(HasUnsavedWorkUseCase);
	private readonly modalStore = inject(ModalStore);

	async execute(context: DiscardContext): Promise<boolean> {
		if (!(await this.hasUnsavedWorkUseCase.execute())) {
			return true;
		}

		const modal = await this.modalStore.open(DiscardLocalDataModalComponent);

		modal.setInput('action', context.action);
		modal.setInput('owner', context.owner?.username ?? null);

		return firstValueFrom(modal.instance.onClose$);
	}
}
