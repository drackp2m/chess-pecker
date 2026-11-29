import { Injectable, inject } from '@angular/core';

import { SyncPull } from '@app/definition/sync-transfer.type';
import { Setting } from '@app/model/setting.model';
import { SettingRepository } from '@app/repository/setting.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PushSettingsUseCase } from '@app/use-case/sync/push-settings.use-case';
import { mergeSettings } from '@app/util/setting-merge';

@Injectable({
	providedIn: 'root',
})
export class PullSettingsUseCase {
	private readonly repository = inject(SettingRepository);
	private readonly apiSdk = inject(ApiSdkService);
	private readonly pushSettingsUseCase = inject(PushSettingsUseCase);

	async execute(): Promise<SyncPull<Setting>> {
		const remote = await this.apiSdk.GET.userSetting('', { cancellable: false });
		const local = await this.repository.list('setting');
		const { adopt, push } = mergeSettings(local, remote);
		const isAdopted = await this.adoptAll(local, adopt);
		const pushed = await this.pushSettingsUseCase.execute(push);

		return {
			rows: await this.repository.list('setting'),
			isChanged: isAdopted || pushed.isChanged,
		};
	}

	private async adoptAll(local: readonly Setting[], adopt: readonly Setting[]): Promise<boolean> {
		if (0 === adopt.length) {
			return false;
		}

		return this.repository.transaction(['setting'], 'readwrite', async (transaction) => {
			const settings = transaction.table('setting');
			let isChanged = false;

			for (const setting of adopt) {
				const expected = local.find((candidate) => setting.type === candidate.type);
				const stored = await settings.find(setting.type);

				if (stored?.updatedAt.getTime() === expected?.updatedAt.getTime()) {
					await settings.upsert(setting);
					isChanged = true;
				}
			}

			return isChanged;
		});
	}
}
