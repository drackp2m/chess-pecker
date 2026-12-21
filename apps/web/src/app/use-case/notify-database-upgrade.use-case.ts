import { Injectable, effect, inject, untracked } from '@angular/core';

import {
	DATABASE_UPGRADED_LABEL,
	FinishedDatabaseUpgrade,
} from '@app/definition/database-upgrade.type';
import { I18n, i18nRef } from '@app/i18n';
import { IndexedDbConnection } from '@app/repository/indexed-db.connection';
import { NotificationService } from '@app/service/notification.service';

@Injectable({
	providedIn: 'root',
})
export class NotifyDatabaseUpgradeUseCase {
	private readonly connection = inject(IndexedDbConnection);
	private readonly notificationService = inject(NotificationService);

	constructor() {
		effect(() => {
			const upgrade = this.connection.upgrade();

			if ('done' !== upgrade.status) {
				return;
			}

			untracked(() => {
				this.execute(upgrade);
			});
		});
	}

	execute(upgrade: FinishedDatabaseUpgrade): void {
		const count = upgrade.droppedFreePlayRuns;

		if (0 < count) {
			const message = i18nRef(I18n.common.DATA_MIGRATED_DROPPED_RUNS, { count });

			this.notificationService.notify(message, { timeout: null });

			return;
		}

		this.notificationService.notify(i18nRef(DATABASE_UPGRADED_LABEL[upgrade.kind]));
	}
}
