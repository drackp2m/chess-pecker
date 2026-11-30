import { Injectable, inject } from '@angular/core';
import type { RegisterRequest } from '@chesspecker/api-definitions';

import { SettingRepository } from '@app/repository/setting.repository';
import { SessionStore } from '@app/store/session.store';
import { ConfirmLocalDataDiscardUseCase } from '@app/use-case/confirm-local-data-discard.use-case';
import { DiscardLocalDataUseCase } from '@app/use-case/discard-local-data.use-case';

@Injectable({
	providedIn: 'root',
})
export class RegisterUseCase {
	private readonly confirmLocalDataDiscardUseCase = inject(ConfirmLocalDataDiscardUseCase);
	private readonly discardLocalDataUseCase = inject(DiscardLocalDataUseCase);
	private readonly settingRepository = inject(SettingRepository);
	private readonly sessionStore = inject(SessionStore);

	async execute(request: RegisterRequest): Promise<boolean> {
		const owner = await this.settingRepository.findOwner();

		if (undefined === owner) {
			return this.sessionStore.register(request);
		}

		if (!(await this.confirmLocalDataDiscardUseCase.execute({ action: 'register', owner }))) {
			return false;
		}

		return this.sessionStore.register(request, () => this.discardLocalDataUseCase.execute());
	}
}
