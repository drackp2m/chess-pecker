import { TestBed } from '@angular/core/testing';
import type { AuthUser, RegisterRequest } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LocalOwner } from '@app/definition/model/setting/local-owner.type';
import { SettingRepository } from '@app/repository/setting.repository';
import { SessionStore } from '@app/store/session.store';
import { ConfirmLocalDataDiscardUseCase } from '@app/use-case/confirm-local-data-discard.use-case';
import { DiscardLocalDataUseCase } from '@app/use-case/discard-local-data.use-case';
import { RegisterUseCase } from '@app/use-case/register.use-case';

type BeforeAdopting = (user: AuthUser) => Promise<void>;

const request: RegisterRequest = { username: 'ada', password: 'secret42' };

const adaStamp: LocalOwner = { uuid: 'uuid-ada', username: 'ada' };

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
		register: vi.fn((_request: RegisterRequest, beforeAdopting?: BeforeAdopting) => {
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

	return {
		settings,
		confirm,
		discard,
		sessionStore,
		hooks,
		register: TestBed.inject(RegisterUseCase),
	};
}

describe('RegisterUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('opens no account when the answer is no', async () => {
		const { register, sessionStore, discard } = configure({ owner: adaStamp, confirmed: false });

		expect(await register.execute(request)).toBe(false);
		expect(sessionStore.register).not.toHaveBeenCalled();
		expect(discard.execute).not.toHaveBeenCalled();
	});

	it('carries an anonymous training into the account it opens', async () => {
		const { register, discard, sessionStore, hooks, confirm } = configure();

		expect(await register.execute(request)).toBe(true);
		expect(sessionStore.register).toHaveBeenCalledWith(request);
		expect(confirm.execute).not.toHaveBeenCalled();
		expect(discard.execute).not.toHaveBeenCalled();
		expect(hooks).toHaveLength(0);
	});

	it('asks before opening an account on a device that belongs to somebody else', async () => {
		const { register, discard, hooks, confirm } = configure({ owner: adaStamp });

		expect(await register.execute(request)).toBe(true);
		expect(confirm.execute).toHaveBeenCalledTimes(1);
		expect(discard.execute).not.toHaveBeenCalled();

		await hooks[0]?.({ uuid: 'uuid-new', username: 'ada', role: 'registered' });

		expect(discard.execute).toHaveBeenCalledTimes(1);
	});

	it('names the account the device belongs to and says the warning comes from signing up', async () => {
		const { register, confirm } = configure({ owner: adaStamp });

		await register.execute(request);

		expect(confirm.execute).toHaveBeenCalledWith({ action: 'register', owner: adaStamp });
	});
});
