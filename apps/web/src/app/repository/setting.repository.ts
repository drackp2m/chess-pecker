import { Injectable } from '@angular/core';
import { StoreNames, StoreValue } from 'idb';

import { LocalOwner } from '@app/definition/model/setting/local-owner.type';
import { Setting } from '@app/model/setting.model';
import { SettingSchema } from '@app/repository/definition/setting-schema.interface';
import { GenericRepository } from '@app/repository/generic.repository';

@Injectable({
	providedIn: 'root',
})
export class SettingRepository extends GenericRepository<SettingSchema> {
	async findOwner(): Promise<LocalOwner | undefined> {
		const stored = await this.find('setting', 'OWNER');

		return stored?.payload as LocalOwner | undefined;
	}

	async upsertOwner(owner: LocalOwner): Promise<void> {
		const payload: LocalOwner = { uuid: owner.uuid, username: owner.username };

		await this.transaction(['setting'], 'readwrite', async (transaction) => {
			const settings = transaction.table('setting');
			const stored = await settings.find('OWNER');

			await settings.upsert(stored?.with({ payload }) ?? new Setting({ type: 'OWNER', payload }));
		});
	}

	/** Covers every read path, not just `list`, so no caller ever sees plain data. */
	protected override hydrate<K extends StoreNames<SettingSchema>>(
		_storeName: K,
		value: StoreValue<SettingSchema, K>,
	): StoreValue<SettingSchema, K> {
		return new Setting(value);
	}
}
