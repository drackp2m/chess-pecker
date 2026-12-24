import { ApplicationRef, Injectable, effect, inject, signal, untracked } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { concat, filter, from, interval } from 'rxjs';

import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { Setting } from '@app/model/setting.model';
import { version } from '@app/package';
import { NotificationService } from '@app/service/notification.service';
import { QuietGameService } from '@app/service/quiet-game.service';
import { SettingStore } from '@app/store/setting.store';
import { SyncStore } from '@app/store/sync.store';

const UPDATE_CHECK_INTERVAL = 30 * 60 * 1000;
const SILENT_SYNC_RELOAD_DELAY = 2500;

@Injectable({
	providedIn: 'root',
})
export class UpdateService {
	private readonly applicationRef = inject(ApplicationRef);
	private readonly swUpdate = inject(SwUpdate);
	private readonly notificationService = inject(NotificationService);
	private readonly quietGame = inject(QuietGameService);
	private readonly settingStore = inject(SettingStore);
	private readonly syncStore = inject(SyncStore);

	private readonly offer = signal<TranslationRef | null>(null);

	private updateNotificationUuid: string | null = null;
	private isUpdateRequired = false;

	constructor() {
		this.notifyVersionChangeOnStartup();
		this.offerUpdateWhenOutdated();
		this.showOfferWhenNotQuiet();

		if (!this.swUpdate.isEnabled) {
			return;
		}

		this.watchForNewVersions();
		this.scheduleUpdateChecks();
		this.watchUnrecoverableState();
	}

	async applyUpdate(): Promise<void> {
		await this.swUpdate.activateUpdate().catch(() => undefined);

		document.location.reload();
	}

	private notifyVersionChangeOnStartup(): void {
		const waitForSetting = effect(() => {
			if (this.settingStore.isLoading()) {
				return;
			}

			this.compareLastSeenVersion();
			waitForSetting.destroy();
		});
	}

	private compareLastSeenVersion(): void {
		const setting = this.settingStore
			.settingEntities()
			.find((setting) => 'LAST_SEEN_VERSION' === setting.type);

		if (undefined === setting) {
			this.settingStore.save(new Setting({ type: 'LAST_SEEN_VERSION', payload: version }));

			return;
		}

		if (version === setting.payload) {
			return;
		}

		this.settingStore.save(setting.with({ payload: version }));
		this.notificationService.notify(i18nRef(I18n.common.APP_UPDATED, { version }));
	}

	private offerUpdateWhenOutdated(): void {
		const waitForOutdated = effect(() => {
			if (!this.syncStore.isOutdated()) {
				return;
			}

			this.isUpdateRequired = true;
			void this.checkForUpdate().then(() => {
				this.offer.set(i18nRef(I18n.common.UPDATE_REQUIRED));
			});
			waitForOutdated.destroy();
		});
	}

	private watchForNewVersions(): void {
		this.swUpdate.versionUpdates
			.pipe(filter((event): event is VersionReadyEvent => 'VERSION_READY' === event.type))
			.subscribe((event) => {
				const newVersion = this.extractVersion(event.latestVersion.appData);

				if (version === newVersion) {
					this.syncUpdateSilently();

					return;
				}

				this.notifyUpdateAvailable(newVersion);
			});
	}

	private syncUpdateSilently(): void {
		this.notificationService.notify(i18nRef(I18n.common.UPDATE_SYNCING), { timeout: null });

		void this.swUpdate
			.activateUpdate()
			.catch(() => undefined)
			.then(() => {
				setTimeout(() => {
					document.location.reload();
				}, SILENT_SYNC_RELOAD_DELAY);
			});
	}

	private notifyUpdateAvailable(newVersion: string | null): void {
		if (this.isUpdateRequired) {
			return;
		}

		this.offer.set(
			null === newVersion
				? i18nRef(I18n.common.UPDATE_AVAILABLE)
				: i18nRef(I18n.common.UPDATE_AVAILABLE_VERSION, { version: newVersion }),
		);
	}

	private showOfferWhenNotQuiet(): void {
		effect(() => {
			const message = this.offer();

			if (null === message || this.quietGame.isQuiet()) {
				return;
			}

			untracked(() => {
				this.offer.set(null);
				this.showOffer(message);
			});
		});
	}

	private showOffer(message: TranslationRef): void {
		if (null !== this.updateNotificationUuid) {
			this.notificationService.dismiss(this.updateNotificationUuid);
		}

		this.updateNotificationUuid = this.notificationService.notify(message, {
			timeout: null,
			isMutable: true,
			action: {
				label: i18nRef(I18n.common.UPDATE_ACTION),
				callback: () => void this.applyUpdate(),
			},
		});
	}

	private extractVersion(appData: object | undefined): string | null {
		const appVersion = (appData as { version?: unknown } | undefined)?.version;

		return 'string' === typeof appVersion ? appVersion : null;
	}

	private scheduleUpdateChecks(): void {
		concat(from(this.applicationRef.whenStable()), interval(UPDATE_CHECK_INTERVAL)).subscribe(
			() => {
				void this.checkForUpdate();
			},
		);

		document.addEventListener('visibilitychange', () => {
			if ('visible' === document.visibilityState) {
				void this.checkForUpdate();
			}
		});
	}

	private async checkForUpdate(): Promise<void> {
		await this.swUpdate.checkForUpdate().catch(() => undefined);
	}

	private watchUnrecoverableState(): void {
		this.swUpdate.unrecoverable.subscribe(() => {
			document.location.reload();
		});
	}
}
