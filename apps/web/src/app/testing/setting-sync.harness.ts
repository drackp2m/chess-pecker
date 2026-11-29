import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { UserSetting } from '@chesspecker/api-definitions';
import { vi } from 'vitest';

import { SettingTypeKey } from '@app/definition/model/setting/setting-type.enum';
import { Setting } from '@app/model/setting.model';
import { SettingRepository } from '@app/repository/setting.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';

export const OLD = new Date('2026-08-01T10:00:00.000Z');

export const NEW = new Date('2026-08-02T10:00:00.000Z');

export const LATER = new Date('2026-08-03T10:00:00.000Z');

export interface SettingHarnessOptions {
	readonly rows?: readonly Setting[];
	readonly remote?: readonly UserSetting[];
	readonly authenticated?: boolean;
}

interface SettingWrite {
	readonly path: { readonly key: string };
	readonly params: { readonly value: unknown; readonly updatedAt: string };
}

export function stored(
	type: SettingTypeKey,
	payload: unknown,
	updatedAt: Date,
	syncedAt?: Date,
): Setting {
	const setting = new Setting({
		type,
		payload: payload as never,
		...(undefined === syncedAt ? {} : { syncedAt }),
	});

	return Object.assign(setting, { updatedAt });
}

export function remoteSetting(key: string, value: unknown, updatedAt: Date): UserSetting {
	return {
		uuid: `remote-${key}`,
		key,
		value: { value },
		createdAt: OLD.toISOString(),
		updatedAt: updatedAt.toISOString(),
	};
}

function localRepository(rows: Map<SettingTypeKey, Setting>) {
	const table = {
		find: (type: SettingTypeKey) => Promise.resolve(rows.get(type)),
		upsert: (next: Setting) => {
			rows.set(next.type, next);

			return Promise.resolve(next);
		},
	};

	return {
		list: vi.fn(() => Promise.resolve([...rows.values()])),
		transaction: vi.fn(
			(_stores: string[], _mode: string, work: (transaction: unknown) => Promise<unknown>) =>
				work({ table: () => table }),
		),
	};
}

export function configureSettings(options: SettingHarnessOptions = {}) {
	const rows = new Map((options.rows ?? []).map((row) => [row.type, row]));
	const local = localRepository(rows);
	const remote = {
		list: vi.fn((_route: string, _options: unknown) => Promise.resolve(options.remote ?? [])),
		upsert: vi.fn((key: string, value: unknown, updatedAt: Date): Promise<UserSetting> =>
			Promise.resolve(remoteSetting(key, value, updatedAt)),
		),
	};
	const apiSdk = {
		GET: { userSetting: remote.list },
		PUT: {
			userSetting: (_route: string, { path, params }: SettingWrite) =>
				remote.upsert(path.key, params.value, new Date(params.updatedAt)),
		},
	};

	const isAuthenticated = signal(options.authenticated ?? true);

	TestBed.configureTestingModule({
		providers: [
			{ provide: SettingRepository, useValue: local },
			{ provide: ApiSdkService, useValue: apiSdk },
			{ provide: SessionStore, useValue: { isAuthenticated } },
		],
	});

	return { rows, local, remote };
}
