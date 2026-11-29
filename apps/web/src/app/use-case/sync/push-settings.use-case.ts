import { Injectable, inject } from '@angular/core';

import {
	isAccountSetting,
	toRemoteKey,
} from '@app/definition/model/setting/setting-scope.constant';
import { SyncPush } from '@app/definition/sync-transfer.type';
import { Setting } from '@app/model/setting.model';
import { SettingRepository } from '@app/repository/setting.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';
import { fromRemote, isPending } from '@app/util/setting-merge';

@Injectable({
	providedIn: 'root',
})
export class PushSettingsUseCase {
	private readonly repository = inject(SettingRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly sessionStore = inject(SessionStore);

	async execute(settings?: readonly Setting[]): Promise<SyncPush<Setting>> {
		if (!this.sessionStore.isAuthenticated()) {
			return { settled: [], isChanged: false };
		}

		const pending = settings ?? (await this.repository.list('setting')).filter(isPending);
		const settled: Setting[] = [];
		let isChanged = false;

		for (const setting of pending) {
			const stored = await this.push(setting);

			if (null !== stored) {
				settled.push(stored);
				isChanged ||= stored.updatedAt.getTime() > setting.updatedAt.getTime();
			}
		}

		return { settled, isChanged };
	}

	private async push(setting: Setting): Promise<Setting | null> {
		if (!isAccountSetting(setting.type)) {
			return null;
		}

		try {
			const answer = await this.apiSdk.PUT.userSetting('/:key', {
				path: { key: toRemoteKey(setting.type) },
				params: { value: setting.payload, updatedAt: setting.updatedAt.toISOString() },
			});
			const next = fromRemote(setting.type, answer, setting);

			return await this.repository.transaction(['setting'], 'readwrite', async (transaction) => {
				const table = transaction.table('setting');
				const stored = await table.find(next.type);
				const isUnchanged = stored?.updatedAt.getTime() === setting.updatedAt.getTime();

				return isUnchanged ? table.upsert(next) : null;
			});
		} catch (error) {
			console.error(`Could not upload the \`${setting.type}\` setting`, error);

			return null;
		}
	}
}
