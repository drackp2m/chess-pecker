import { TestBed } from '@angular/core/testing';
import type { AuthUser, LoginRequest } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LocalOwner } from '@app/definition/model/setting/local-owner.type';
import { SettingRepository } from '@app/repository/setting.repository';
import { SessionStore } from '@app/store/session.store';
import { ConfirmLocalDataDiscardUseCase } from '@app/use-case/confirm-local-data-discard.use-case';
import { DiscardLocalDataUseCase } from '@app/use-case/discard-local-data.use-case';
import { LoginUseCase } from '@app/use-case/login.use-case';

type BeforeAdopting = (user: AuthUser) => Promise<void>;

const ada: AuthUser = { uuid: 'uuid-ada', username: 'ada', role: 'registered' };

const adaAgain: AuthUser = { uuid: 'uuid-other', username: 'ada', role: 'registered' };

const bob: AuthUser = { uuid: 'uuid-bob', username: 'bob', role: 'registered' };

const adaStamp: LocalOwner = { uuid: 'uuid-ada', username: 'ada' };

function credentials(username: string): LoginRequest {
	return { username, password: 'secret42' };
}

interface Options {
	readonly owner?: LocalOwner;
	readonly confirmed?: boolean;
}

function configure(options: Options = {}) {
	const hooks: BeforeAdopting[] = [];
	const settings = {
		findOwner: vi.fn(() => Promise.resolve(options.owner)),
		upsertOwner: vi.fn(() => Promise.resolve()),
	};
	const confirm = {
		execute: vi.fn(() => Promise.resolve(options.confirmed ?? true)),
	};
	const discard = {
		execute: vi.fn(() => Promise.resolve()),
	};
	const sessionStore = {
		login: vi.fn((_request: LoginRequest, beforeAdopting?: BeforeAdopting) => {
			if (undefined !== beforeAdopting) {
				hooks.push(beforeAdopting);
			}

			return Promise.resolve(true);
		}),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: SettingRepository, useValue: settings },
			{ provide: ConfirmLocalDataDiscardUseCase, useValue: confirm },
			{ provide: DiscardLocalDataUseCase, useValue: discard },
			{ provide: SessionStore, useValue: sessionStore },
		],
	});

	return { settings, confirm, discard, sessionStore, hooks, login: TestBed.inject(LoginUseCase) };
}

async function adopt(hooks: readonly BeforeAdopting[], user: AuthUser): Promise<void> {
	await hooks[0]?.(user);
}

describe('LoginUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('never asks the API for a session the answer said no to', async () => {
		const { login, sessionStore, discard } = configure({ owner: adaStamp, confirmed: false });

		expect(await login.execute(credentials('bob'))).toBe(false);
		expect(sessionStore.login).not.toHaveBeenCalled();
		expect(discard.execute).not.toHaveBeenCalled();
	});

	it('lets the device owner back in without touching what they trained offline', async () => {
		const { login, discard, settings, hooks, confirm } = configure({ owner: adaStamp });

		expect(await login.execute(credentials('ada'))).toBe(true);

		await adopt(hooks, ada);

		expect(confirm.execute).not.toHaveBeenCalled();
		expect(discard.execute).not.toHaveBeenCalled();
		expect(settings.upsertOwner).toHaveBeenCalledWith(ada);
	});

	it('asks before handing the device to a different account', async () => {
		const { login, discard, settings, hooks, confirm } = configure({ owner: adaStamp });

		expect(await login.execute(credentials('bob'))).toBe(true);
		expect(confirm.execute).toHaveBeenCalledTimes(1);

		await adopt(hooks, bob);

		expect(discard.execute).toHaveBeenCalledTimes(1);
		expect(settings.upsertOwner).toHaveBeenCalledWith(bob);
	});

	it('offers to keep the work by signing up when nobody had claimed the device', async () => {
		const { login, confirm } = configure();

		await login.execute(credentials('ada'));

		expect(confirm.execute).toHaveBeenCalledWith({ action: 'login', owner: undefined });
	});

	it('names the account the device belongs to when another one logs in', async () => {
		const { login, confirm } = configure({ owner: adaStamp });

		await login.execute(credentials('bob'));

		expect(confirm.execute).toHaveBeenCalledWith({ action: 'login', owner: adaStamp });
	});

	it('clears a device nobody had claimed before adopting it', async () => {
		const { login, discard, settings, hooks } = configure();

		expect(await login.execute(credentials('ada'))).toBe(true);

		await adopt(hooks, ada);

		expect(discard.execute).toHaveBeenCalledTimes(1);
		expect(settings.upsertOwner).toHaveBeenCalledWith(ada);
	});

	it('discards without asking when the same name turns out to be another account', async () => {
		const { login, discard, hooks, confirm } = configure({ owner: adaStamp });

		expect(await login.execute(credentials('ada'))).toBe(true);
		expect(confirm.execute).not.toHaveBeenCalled();

		await adopt(hooks, adaAgain);

		expect(discard.execute).toHaveBeenCalledTimes(1);
	});

	it('waits for the session to be adopted before it wipes anything', async () => {
		const { login, discard, hooks } = configure();

		await login.execute(credentials('ada'));

		expect(discard.execute).not.toHaveBeenCalled();

		await adopt(hooks, ada);

		expect(discard.execute).toHaveBeenCalledTimes(1);
	});
});
