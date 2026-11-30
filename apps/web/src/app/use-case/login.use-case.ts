import { Injectable, inject } from '@angular/core';
import type { AuthUser, LoginRequest } from '@chesspecker/api-definitions';

import { LocalOwner } from '@app/definition/model/setting/local-owner.type';
import { SettingRepository } from '@app/repository/setting.repository';
import { SessionStore } from '@app/store/session.store';
import { ConfirmLocalDataDiscardUseCase } from '@app/use-case/confirm-local-data-discard.use-case';
import { DiscardLocalDataUseCase } from '@app/use-case/discard-local-data.use-case';

@Injectable({
	providedIn: 'root',
})
export class LoginUseCase {
	private readonly confirmLocalDataDiscardUseCase = inject(ConfirmLocalDataDiscardUseCase);
	private readonly discardLocalDataUseCase = inject(DiscardLocalDataUseCase);
	private readonly settingRepository = inject(SettingRepository);
	private readonly sessionStore = inject(SessionStore);

	async execute(request: LoginRequest): Promise<boolean> {
		const owner = await this.settingRepository.findOwner();

		if (
			owner?.username !== request.username &&
			!(await this.confirmLocalDataDiscardUseCase.execute({ action: 'login', owner }))
		) {
			return false;
		}

		return this.sessionStore.login(request, (user) => this.adopt(owner, user));
	}

	private async adopt(owner: LocalOwner | undefined, user: AuthUser): Promise<void> {
		if (owner?.uuid !== user.uuid) {
			await this.discardLocalDataUseCase.execute();
		}

		await this.settingRepository.upsertOwner(user);
	}
}
