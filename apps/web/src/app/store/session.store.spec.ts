import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import type { AuthUser } from '@chesspecker/api-definitions';
import { Subject, firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiPolicy } from '@app/definition/api-policy.constant';
import { I18n } from '@app/i18n';
import { SettingRepository } from '@app/repository/setting.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';
import { provideTestingI18n } from '@app/testing/i18n.harness';

interface AuthApiStub {
	register: (...args: unknown[]) => Promise<AuthUser>;
	login: (...args: unknown[]) => Promise<void>;
	logout: (...args: unknown[]) => Promise<void>;
	refreshSession: (...args: unknown[]) => Promise<void>;
	getCurrentUser: (...args: unknown[]) => Promise<AuthUser>;
}

const credentials = { username: 'pecker', password: 'secret42' };

const authUser: AuthUser = { uuid: 'uuid', username: 'pecker', role: 'registered' };

// `HttpErrorResponse` implements `Error` without extending it, so a stub throws it rather
// than rejecting with it. Every caller awaits inside a `try` either way.
function rejectsWith(status: number, error: unknown): () => never {
	return () => {
		throw new HttpErrorResponse({ status, error });
	};
}

function anonymousUntilLogin(onRead: () => void = () => undefined): () => Promise<AuthUser> {
	let probed = false;

	return () => {
		if (!probed) {
			probed = true;

			throw new HttpErrorResponse({ status: 401, error: { message: { jwt: 'invalid' } } });
		}

		onRead();

		return Promise.resolve(authUser);
	};
}

function createAuthApi(overrides: Partial<AuthApiStub> = {}): AuthApiStub {
	return {
		register: vi.fn(() => Promise.resolve(authUser)),
		login: vi.fn(() => Promise.resolve()),
		logout: vi.fn(() => Promise.resolve()),
		refreshSession: vi.fn(rejectsWith(401, { message: { refreshToken: 'invalid' } })),
		getCurrentUser: vi.fn(() => Promise.resolve(authUser)),
		...overrides,
	};
}

function toApiSdk(api: AuthApiStub) {
	const reads: Record<string, () => Promise<unknown>> = {
		'/logout': () => api.logout(),
		'/refresh-session': () => api.refreshSession(),
		'/me': () => api.getCurrentUser(),
	};
	const writes: Record<string, (params: unknown) => Promise<unknown>> = {
		'/login': (params) => api.login(params),
		'/register': (params) => api.register(params),
	};

	return {
		GET: { auth: (route: string) => reads[route]?.() },
		POST: {
			auth: (route: string, options: { params: unknown }) => writes[route]?.(options.params),
		},
	};
}

async function settle(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

function createSettings(writeFails = false) {
	return {
		upsertOwner: vi.fn(() =>
			writeFails ? Promise.reject(new Error('quota exceeded')) : Promise.resolve(),
		),
	};
}

function injectStore(api: AuthApiStub, settings = createSettings()): SessionStore {
	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			SessionStore,
			{ provide: ApiSdkService, useValue: toApiSdk(api) },
			{ provide: SettingRepository, useValue: settings },
		],
	});

	return TestBed.inject(SessionStore);
}

async function createStore(api: AuthApiStub, settings = createSettings()): Promise<SessionStore> {
	const store = injectStore(api, settings);

	await store.restore();

	return store;
}

describe('SessionStore', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('opens as authenticated with whoever the cookies belong to', async () => {
		const store = await createStore(createAuthApi());

		expect(store.isAuthenticated()).toBe(true);
		expect(store.username()).toBe('pecker');
	});

	// `authInterceptor` fires one refresh per failed request, and rotating tokens make the
	// second close the session, so the store owes it a single shared round trip.
	it('shares one refresh between everything that failed at the same instant', async () => {
		const refreshSession = vi.fn(() => Promise.resolve());
		const store = await createStore(createAuthApi({ refreshSession }));

		await Promise.all([store.refresh(), store.refresh(), store.refresh()]);

		expect(refreshSession).toHaveBeenCalledTimes(1);
	});

	it('renews again once the shared refresh has settled', async () => {
		const refreshSession = vi.fn(() => Promise.resolve());
		const store = await createStore(createAuthApi({ refreshSession }));

		await store.refresh();
		await store.refresh();

		expect(refreshSession).toHaveBeenCalledTimes(2);
	});

	it('drops the session when the API refuses to renew it', async () => {
		const store = await createStore(createAuthApi());

		await store.login(credentials);
		store.expire();

		expect(store.isAnonymous()).toBe(true);
		expect(store.username()).toBeNull();
	});

	it('falls back to anonymous when there is no session to restore', async () => {
		const store = await createStore(
			createAuthApi({
				getCurrentUser: vi.fn(rejectsWith(401, { message: { jwt: 'invalid' } })),
			}),
		);

		expect(store.isAnonymous()).toBe(true);
	});

	// The distinction the connection state rests on: a 401 is an answer, no network is the
	// absence of one, and reading the second as `anonymous` logs out an open session.
	it('separates a server that does not answer from a session that does not exist', async () => {
		const store = await createStore(createAuthApi({ getCurrentUser: vi.fn(rejectsWith(0, null)) }));

		expect(store.isUnreachable()).toBe(true);
		expect(store.isAnonymous()).toBe(false);
	});

	it('treats a gateway that gave up on a cold start as unreachable', async () => {
		const store = await createStore(
			createAuthApi({ getCurrentUser: vi.fn(rejectsWith(502, null)) }),
		);

		expect(store.isUnreachable()).toBe(true);
	});

	it('stops waiting for a server that does not answer, and still takes a late answer', async () => {
		vi.useFakeTimers();

		const answer = new Subject<AuthUser>();
		const getCurrentUser = vi.fn(() => firstValueFrom(answer));
		const store = injectStore(createAuthApi({ getCurrentUser }));
		const restored = store.restore();

		await vi.advanceTimersByTimeAsync(ApiPolicy.sessionPatienceMs);

		expect(store.isUnreachable()).toBe(true);

		answer.next(authUser);
		await restored;

		expect(store.isAuthenticated()).toBe(true);

		vi.useRealTimers();
	});

	it('picks the session up when a retry finds the server awake', async () => {
		let isAwake = false;
		const getCurrentUser = vi.fn(() => {
			if (!isAwake) {
				throw new HttpErrorResponse({ status: 0, error: null });
			}

			return Promise.resolve(authUser);
		});

		const store = await createStore(createAuthApi({ getCurrentUser }));

		expect(store.isUnreachable()).toBe(true);

		isAwake = true;
		await store.retry();

		expect(store.isAuthenticated()).toBe(true);
	});

	// A cold start is 30–50 seconds of a call that has not failed yet, so a retry during
	// it would only queue a second one behind the same wait.
	it('ignores a retry while the first call is still out', async () => {
		const getCurrentUser = vi.fn(() => new Promise<AuthUser>(() => undefined));
		const store = injectStore(createAuthApi({ getCurrentUser }));

		void store.restore();
		await store.retry();

		expect(getCurrentUser).toHaveBeenCalledTimes(1);
	});

	it('keeps a fresh answer instead of asking again when the app comes back', async () => {
		const api = createAuthApi();
		const store = await createStore(api);

		await store.revalidate();

		expect(api.getCurrentUser).toHaveBeenCalledTimes(1);
	});

	it('asks again as soon as it can when nobody answered', async () => {
		const getCurrentUser = vi
			.fn(() => Promise.resolve(authUser))
			.mockImplementationOnce(rejectsWith(0, null));
		const store = await createStore(createAuthApi({ getCurrentUser }));

		expect(store.isUnreachable()).toBe(true);

		await store.revalidate();

		expect(store.isAuthenticated()).toBe(true);
	});

	// The case the whole revalidation exists for: a tab left open long enough for the
	// server to fall asleep and the session to expire behind it.
	it('asks again when the answer it has is old', async () => {
		vi.useFakeTimers();

		const api = createAuthApi();
		const store = await createStore(api);

		vi.setSystemTime(Date.now() + 10 * 60 * 1000);
		await store.revalidate();

		expect(api.getCurrentUser).toHaveBeenCalledTimes(2);

		vi.useRealTimers();
	});

	it('shares one round trip between everything that asks at once', async () => {
		const getCurrentUser = vi.fn(() => Promise.resolve(authUser));
		const store = injectStore(createAuthApi({ getCurrentUser }));

		await Promise.all([store.restore(), store.restore(), store.restore()]);

		expect(getCurrentUser).toHaveBeenCalledTimes(1);
	});

	it('keeps the username of whoever logs in', async () => {
		const store = await createStore(createAuthApi());

		const succeeded = await store.login(credentials);

		expect(succeeded).toBe(true);
		expect(store.isAuthenticated()).toBe(true);
		expect(store.username()).toBe('pecker');
	});

	it('turns a rejected login into a readable error', async () => {
		// No session to restore either: this is the login page of an anonymous visitor.
		const store = await createStore(
			createAuthApi({
				getCurrentUser: vi.fn(rejectsWith(401, { message: { jwt: 'invalid' } })),
				login: vi.fn(rejectsWith(401, { message: { password: 'not match' } })),
			}),
		);

		const succeeded = await store.login(credentials);

		expect(succeeded).toBe(false);
		expect(store.isAuthenticated()).toBe(false);
		expect(store.error()).toEqual({ key: I18n.common.WRONG_CREDENTIALS });
	});

	it('runs the hook after the API answers and before the session is adopted', async () => {
		const order: string[] = [];
		const api = createAuthApi({
			login: vi.fn(() => {
				order.push('login');

				return Promise.resolve();
			}),
			getCurrentUser: vi.fn(
				anonymousUntilLogin(() => {
					order.push('who');
				}),
			),
		});
		const store = await createStore(api);

		const succeeded = await store.login(credentials, (user) => {
			order.push(`adopt ${user.uuid} while ${store.status()}`);

			return Promise.resolve();
		});

		expect(succeeded).toBe(true);
		expect(order).toEqual(['login', 'who', 'adopt uuid while anonymous']);
		expect(store.isAuthenticated()).toBe(true);
	});

	it('adopts nothing when the credentials are refused', async () => {
		const store = await createStore(
			createAuthApi({
				getCurrentUser: vi.fn(rejectsWith(401, { message: { jwt: 'invalid' } })),
				login: vi.fn(rejectsWith(401, { message: { password: 'not match' } })),
			}),
		);
		const beforeAdopting = vi.fn(() => Promise.resolve());

		expect(await store.login(credentials, beforeAdopting)).toBe(false);
		expect(beforeAdopting).not.toHaveBeenCalled();
	});

	it('logs in with the credentials it just registered', async () => {
		const login = vi.fn(() => Promise.resolve());
		const store = await createStore(createAuthApi({ login }));

		const succeeded = await store.register(credentials);

		expect(succeeded).toBe(true);
		expect(login).toHaveBeenCalledWith(credentials);
		expect(store.isAuthenticated()).toBe(true);
	});

	it('hands the same hook down from register to log in', async () => {
		const store = await createStore(
			createAuthApi({ getCurrentUser: vi.fn(anonymousUntilLogin()) }),
		);
		const seen: string[] = [];

		const succeeded = await store.register(credentials, (user) => {
			seen.push(`${user.uuid} while ${store.status()}`);

			return Promise.resolve();
		});

		expect(succeeded).toBe(true);
		expect(seen).toEqual(['uuid while anonymous']);
	});

	it('reports the field the API complains about when registering', async () => {
		const store = await createStore(
			createAuthApi({
				register: vi.fn(rejectsWith(412, { message: { username: 'already exists' } })),
			}),
		);

		const succeeded = await store.register(credentials);

		expect(succeeded).toBe(false);
		expect(store.error()).toEqual({
			key: I18n.common.SERVER_DETAIL,
			params: { detail: 'username already exists.' },
		});
	});

	it('drops the session on log out', async () => {
		const store = await createStore(createAuthApi());

		await store.login(credentials);

		expect(await store.logout()).toBe(true);
		expect(store.isAnonymous()).toBe(true);
		expect(store.username()).toBeNull();
	});

	// The cookies are `httpOnly`: if the API does not expire them the session is still open,
	// and going `anonymous` would only hide that logout did nothing.
	it('keeps the session when the API cannot close it', async () => {
		const store = await createStore(createAuthApi({ logout: vi.fn(rejectsWith(500, null)) }));

		await store.login(credentials);

		expect(await store.logout()).toBe(false);
		expect(store.isAuthenticated()).toBe(true);
		expect(store.error()).toEqual({ key: I18n.common.LOG_OUT_FAILED });
	});
});

describe('SessionStore, stamping the device with its owner', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('swallows a write that fails so the session still opens', async () => {
		const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		const store = await createStore(createAuthApi(), createSettings(true));

		TestBed.tick();
		await settle();

		expect(logged).toHaveBeenCalled();
		expect(store.isAuthenticated()).toBe(true);
	});

	it('stamps nothing while nobody is signed in', async () => {
		const settings = createSettings();

		await createStore(
			createAuthApi({ getCurrentUser: vi.fn(rejectsWith(401, { message: { jwt: 'invalid' } })) }),
			settings,
		);

		TestBed.tick();
		await settle();

		expect(settings.upsertOwner).not.toHaveBeenCalled();
	});

	it('stamps the device for whoever the boot probe finds already logged in', async () => {
		const settings = createSettings();

		await createStore(createAuthApi(), settings);

		TestBed.tick();
		await settle();

		expect(settings.upsertOwner).toHaveBeenCalledWith(authUser);
	});
});
