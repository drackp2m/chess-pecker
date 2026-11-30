import { Injectable, effect, inject } from '@angular/core';
import { patchState, signalStore, type, withState } from '@ngrx/signals';
import {
	entityConfig,
	setAllEntities,
	setEntities,
	setEntity,
	withEntities,
} from '@ngrx/signals/entities';

import { SETTING_ENTITY, isClearedOnLogout } from '@app/definition/entity-policy.constant';
import type { TranslationRef } from '@app/definition/i18n.type';
import { Resettable } from '@app/definition/resettable.interface';
import { I18n, i18nRef } from '@app/i18n';
import { Setting } from '@app/model/setting.model';
import { SettingRepository } from '@app/repository/setting.repository';
import { NotificationService } from '@app/service/notification.service';
import { SessionStore } from '@app/store/session.store';
import { PullSettingsUseCase } from '@app/use-case/sync/pull-settings.use-case';
import { PushSettingsUseCase } from '@app/use-case/sync/push-settings.use-case';

interface SettingStoreProps {
	isLoading: boolean;
	error: TranslationRef | null;
	arrived: readonly Setting[] | null;
}

const initialState: SettingStoreProps = {
	isLoading: false,
	error: null,
	arrived: null,
};

const LOAD_ERROR_MESSAGE = i18nRef(I18n.common.SETTINGS_LOAD_ERROR);
const SAVE_ERROR_MESSAGE = i18nRef(I18n.common.SETTINGS_SAVE_ERROR);
const BLOCKED_UPGRADE_MESSAGE = i18nRef(I18n.common.SETTINGS_BLOCKED_UPGRADE);

const settingConfig = entityConfig({
	entity: type<Setting>(),
	collection: 'setting',
	selectId: (setting) => setting.type,
});

@Injectable({
	providedIn: 'root',
})
export class SettingStore
	extends signalStore(
		{ protectedState: false },
		withState(initialState),
		withEntities(settingConfig),
	)
	implements Resettable
{
	private readonly settingRepository = inject(SettingRepository);
	private readonly notificationService = inject(NotificationService);
	private readonly sessionStore = inject(SessionStore);
	private readonly pullSettingsUseCase = inject(PullSettingsUseCase);
	private readonly pushSettingsUseCase = inject(PushSettingsUseCase);

	private loaded: Promise<void> = Promise.resolve();

	constructor() {
		super();

		this.watchBlockedUpgrade();
		this.fetchData();
		this.watchSession();
	}

	/**
	 * An upsert keyed by `type`, replacing the entity outright. Deliberately not
	 * `updateEntity`, which merges into a literal and drops the `Setting` prototype.
	 */
	save(item: Setting): void {
		void this.settingRepository
			.upsert('setting', item)
			.then((saved) => {
				patchState(this, setEntity(saved, settingConfig), { error: null });

				void this.push(saved);
			})
			.catch((error: unknown) => {
				console.error(`Could not save the \`${item.type}\` setting`, error);

				this.notificationService.notify(SAVE_ERROR_MESSAGE);
				patchState(this, { error: SAVE_ERROR_MESSAGE });
			});
	}

	reset(): void {
		const kept = this.settingEntities().filter(
			(setting) => !isClearedOnLogout(SETTING_ENTITY[setting.type]),
		);

		patchState(this, setAllEntities(kept, settingConfig), { error: null, arrived: kept });
	}

	private async push(setting: Setting): Promise<void> {
		const { settled, isChanged } = await this.pushSettingsUseCase.execute([setting]);

		patchState(this, setEntities([...settled], settingConfig));

		if (isChanged) {
			patchState(this, { arrived: this.settingEntities() });
		}
	}

	private watchSession(): void {
		let isPulled = false;

		effect(() => {
			if (!this.sessionStore.isAuthenticated()) {
				isPulled = false;

				return;
			}

			if (!isPulled) {
				isPulled = true;

				void this.pull();
			}
		});
	}

	private async pull(): Promise<void> {
		try {
			await this.loaded;

			const { rows, isChanged } = await this.pullSettingsUseCase.execute();

			patchState(
				this,
				setAllEntities([...rows], settingConfig),
				isChanged ? { arrived: rows } : {},
			);
		} catch (error: unknown) {
			console.error('Could not pull the stored settings', error);
		}
	}

	private watchBlockedUpgrade(): void {
		let notificationUuid: string | null = null;

		effect(() => {
			if (this.settingRepository.isUpgradeBlocked()) {
				notificationUuid ??= this.notificationService.notify(BLOCKED_UPGRADE_MESSAGE, {
					timeout: null,
				});

				return;
			}

			if (null !== notificationUuid) {
				this.notificationService.dismiss(notificationUuid);

				notificationUuid = null;
			}
		});
	}

	private fetchData(): void {
		patchState(this, { isLoading: true });

		this.loaded = this.settingRepository
			.list('setting')
			.then((items) => {
				patchState(this, setAllEntities(items, settingConfig), { arrived: items });
			})
			.catch((error: unknown) => {
				console.error('Could not load the stored settings', error);

				this.notificationService.notify(LOAD_ERROR_MESSAGE);
				patchState(this, { error: LOAD_ERROR_MESSAGE, arrived: [] });
			})
			.finally(() => {
				patchState(this, { isLoading: false });
			});
	}
}
