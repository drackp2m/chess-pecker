import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AuthUser, LoginRequest, RegisterRequest } from '@chesspecker/api-definitions';
import {
	IDBCursor,
	IDBDatabase,
	IDBFactory,
	IDBIndex,
	IDBKeyRange,
	IDBObjectStore,
	IDBRequest,
	IDBTransaction,
} from 'fake-indexeddb';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	ENTITIES,
	ENTITY_POLICY,
	Entity,
	EntityPolicy,
	SETTING_ENTITY,
	UnsavedEntity,
	isClearedOnLogout,
	keysOf,
} from '@app/definition/entity-policy.constant';
import { LocalOwner } from '@app/definition/model/setting/local-owner.type';
import { SETTING_SCOPE } from '@app/definition/model/setting/setting-scope.constant';
import { Setting } from '@app/model/setting.model';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { TrainingRow } from '@app/repository/definition/training-schema.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { SettingRepository } from '@app/repository/setting.repository';
import { ActivityStore } from '@app/store/activity.store';
import { AvatarStore } from '@app/store/avatar.store';
import { BookmarkStore } from '@app/store/bookmark.store';
import { FriendStore } from '@app/store/friend.store';
import { GameImportStore } from '@app/store/game-import.store';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { LiveGameStore } from '@app/store/live-game.store';
import { ModalStore } from '@app/store/modal.store';
import { NotificationStore } from '@app/store/notification.store';
import { ProfileStore } from '@app/store/profile.store';
import { ReceivedShareStore } from '@app/store/received-share.store';
import { RESETTABLE_STORES } from '@app/store/resettable-stores.token';
import { SessionStore } from '@app/store/session.store';
import { SettingStore } from '@app/store/setting.store';
import { ShareStore } from '@app/store/share.store';
import { SyncStore } from '@app/store/sync.store';
import { TrainingStore } from '@app/store/training.store';
import { UnansweredPlayStore } from '@app/store/unanswered-play.store';
import { UserDirectoryStore } from '@app/store/user-directory.store';
import { friendGameRow } from '@app/testing/game.harness';
import { CountUnsavedWorkUseCase } from '@app/use-case/count-unsaved-work.use-case';
import { LoginUseCase } from '@app/use-case/login.use-case';
import { LogoutUseCase } from '@app/use-case/logout.use-case';
import { RegisterUseCase } from '@app/use-case/register.use-case';

type StoredEntity = {
	[E in Entity]: (typeof ENTITY_POLICY)[E]['localData'] extends 'indexed-db' ? E : never;
}[Entity];

interface Fixture {
	readonly pieces: number;
	write(db: LocalDataRepository): Promise<void>;
	present(db: LocalDataRepository): Promise<number>;
	push?(db: LocalDataRepository): Promise<void>;
}

interface Context {
	readonly login: LoginUseCase;
	readonly logout: LogoutUseCase;
	readonly register: RegisterUseCase;
}

interface Transition {
	readonly name: string;
	readonly owner: LocalOwner | undefined;
	readonly asks: boolean;
	readonly clears: boolean;
	readonly pushes: boolean;
	run(context: Context): Promise<boolean>;
}

const NOW = new Date('2026-11-28T10:00:00.000Z');

const ACCOUNTS: Readonly<Record<string, AuthUser>> = {
	ada: { uuid: 'uuid-ada', username: 'ada', role: 'registered' },
	bob: { uuid: 'uuid-bob', username: 'bob', role: 'registered' },
	carol: { uuid: 'uuid-carol', username: 'carol', role: 'registered' },
};

const ADA_OWNS: LocalOwner = { uuid: 'uuid-ada', username: 'ada' };

const STORES = [
	ActivityStore,
	AvatarStore,
	BookmarkStore,
	FriendStore,
	GameImportStore,
	GameInvitationStore,
	LiveGameStore,
	NotificationStore,
	ProfileStore,
	ReceivedShareStore,
	SettingStore,
	ShareStore,
	TrainingStore,
	UnansweredPlayStore,
	UserDirectoryStore,
] as const;

const PENDING_TRAINING: TrainingRow = {
	uuid: 'training-1',
	status: 'running',
	clientRef: 'training-1',
	createdAt: NOW,
	updatedAt: NOW,
	pendingSince: NOW,
};

const SYNCED_TRAINING: TrainingRow = {
	uuid: 'training-1',
	status: 'running',
	clientRef: 'training-1',
	createdAt: NOW,
	updatedAt: NOW,
	syncedAt: NOW,
};

const PENDING_GAME: GameRow = {
	uuid: 'game-1',
	kind: 'engine',
	startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
	record: ['e2e4'],
	status: 'playing',
	result: null,
	termination: null,
	playerColor: 'white',
	orientation: 'white',
	showAnalysis: false,
	opponentModel: 'stockfish',
	stockfishElo: 1500,
	clientRef: 'game-1',
	createdAt: NOW,
	updatedAt: NOW,
	pendingSince: NOW,
};

const PENDING_POSITION: PositionRow = {
	uuid: 'position-1',
	clientRef: 'position-1',
	fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1',
	visibility: null,
	createdAt: NOW,
	updatedAt: NOW,
	pendingSince: NOW,
};

function credentials(username: string): LoginRequest & RegisterRequest {
	return { username, password: 'secret42' };
}

function account(username: string): AuthUser {
	const user = ACCOUNTS[username];

	if (undefined === user) {
		throw new Error(`No account called ${username}`);
	}

	return user;
}

async function has(found: Promise<unknown>): Promise<number> {
	return undefined === (await found) ? 0 : 1;
}

function stamped(setting: Setting, syncedAt?: Date): Setting {
	return Object.assign(setting, { updatedAt: NOW }, undefined === syncedAt ? {} : { syncedAt });
}

function settingFixture(setting: () => Setting): Fixture {
	return {
		pieces: 1,
		write: async (db) => {
			await db.upsert('setting', stamped(setting()));
		},
		present: (db) => has(db.find('setting', setting().type)),
	};
}

const FIXTURES: Readonly<Record<StoredEntity, Fixture>> = {
	training: {
		pieces: 3,
		write: async (db) => {
			await db.upsert('training', PENDING_TRAINING);
			await db.upsert('attemptCursor', {
				trainingUuid: 'training-1',
				cursor: 'cut',
				updatedAt: NOW,
			});
			await db.upsert('syncCursor', { key: 'training', cursor: 'cut', updatedAt: NOW });
		},
		present: async (db) =>
			(await has(db.find('training', 'training-1'))) +
			(await has(db.find('attemptCursor', 'training-1'))) +
			(await has(db.find('syncCursor', 'training'))),
		push: async (db) => {
			await db.upsert('training', SYNCED_TRAINING);
		},
	},
	bookmark: {
		pieces: 1,
		write: async (db) => {
			await db.upsert('puzzleBookmark', {
				lichessId: 'AbCd1',
				type: 'favorite',
				createdAt: NOW,
				updatedAt: NOW,
			});
		},
		present: (db) => has(db.find('puzzleBookmark', 'AbCd1')),
		push: async (db) => {
			await db.upsert('puzzleBookmark', {
				lichessId: 'AbCd1',
				type: 'favorite',
				createdAt: NOW,
				updatedAt: NOW,
				syncedAt: NOW,
			});
		},
	},
	accountSetting: {
		...settingFixture(() => new Setting({ type: 'THEME', payload: 'dark' })),
		push: async (db) => {
			await db.upsert('setting', stamped(new Setting({ type: 'THEME', payload: 'dark' }), NOW));
		},
	},
	owner: {
		pieces: 1,
		write: () => Promise.resolve(),
		present: async (db) => {
			const stored = await db.find('setting', 'OWNER');

			return ADA_OWNS.uuid === (stored?.payload as LocalOwner | undefined)?.uuid ? 1 : 0;
		},
	},
	lastSeenVersion: settingFixture(
		() => new Setting({ type: 'LAST_SEEN_VERSION', payload: '1.0.0' }),
	),
	intro: settingFixture(
		() => new Setting({ type: 'INTRO', payload: { step: 3, isCompleted: true } }),
	),
	game: {
		pieces: 2,
		write: async (db) => {
			await db.upsert('game', PENDING_GAME);
			await db.upsert('syncCursor', { key: 'game', cursor: 'cut', updatedAt: NOW });
		},
		present: async (db) =>
			(await has(db.find('game', 'game-1'))) + (await has(db.find('syncCursor', 'game'))),
		push: async (db) => {
			const { pendingSince: _pending, ...synced } = PENDING_GAME;

			await db.upsert('game', { ...synced, syncedAt: NOW });
		},
	},
	position: {
		pieces: 2,
		write: async (db) => {
			await db.upsert('position', PENDING_POSITION);
			await db.upsert('syncCursor', { key: 'position', cursor: 'cut', updatedAt: NOW });
		},
		present: async (db) =>
			(await has(db.find('position', 'position-1'))) +
			(await has(db.find('syncCursor', 'position'))),
		push: async (db) => {
			const { pendingSince: _pending, ...synced } = PENDING_POSITION;

			await db.upsert('position', { ...synced, syncedAt: NOW });
		},
	},
	friendGame: {
		pieces: 2,
		write: async (db) => {
			await db.upsert('friendGame', friendGameRow({ uuid: 'friend-game-1' }));
			await db.upsert('syncCursor', { key: 'friendGame', cursor: 'cut', updatedAt: NOW });
		},
		present: async (db) =>
			(await has(db.find('friendGame', 'friend-game-1'))) +
			(await has(db.find('syncCursor', 'friendGame'))),
	},
	library: {
		pieces: 1,
		write: async (db) => {
			await db.upsert('puzzleSet', {
				uuid: 'set-1',
				name: 'Importados',
				lichessIds: ['AbCd1'],
				createdAt: NOW,
				updatedAt: NOW,
			});
		},
		present: (db) => has(db.find('puzzleSet', 'set-1')),
	},
	sentShare: {
		pieces: 2,
		write: async (db) => {
			await db.upsert('share', {
				uuid: 'share-1',
				lichessId: 'AbCd1',
				message: null,
				sender: { user: { uuid: 'uuid-ada', username: 'ada' }, result: null },
				recipients: [],
				createdAt: NOW,
				updatedAt: NOW,
			});
			await db.upsert('syncCursor', { key: 'share', cursor: 'cut', updatedAt: NOW });
		},
		present: async (db) =>
			(await has(db.find('share', 'share-1'))) + (await has(db.find('syncCursor', 'share'))),
	},
	catalog: {
		pieces: 2,
		write: async (db) => {
			await db.upsert('puzzle', {
				lichessId: 'AbCd1',
				fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
				moves: ['e2e4'],
				rating: 1500,
				themes: [],
				createdAt: NOW,
				updatedAt: NOW,
			});
			await db.upsert('syncCursor', { key: 'catalog', cursor: 'AbCd1', updatedAt: NOW });
		},
		present: async (db) =>
			(await has(db.find('puzzle', 'AbCd1'))) + (await has(db.find('syncCursor', 'catalog'))),
	},
};

const REGISTERING_ON_A_FREE_DEVICE: Transition = {
	name: 'registering on a device nobody owns',
	owner: undefined,
	asks: false,
	clears: false,
	pushes: false,
	run: ({ register }) => register.execute(credentials('carol')),
};

const LOGGING_OUT: Transition = {
	name: 'logging out',
	owner: ADA_OWNS,
	asks: true,
	clears: true,
	pushes: true,
	run: ({ logout }) => logout.execute(),
};

const TRANSITIONS: readonly Transition[] = [
	{
		name: 'logging in with the account that owns the device',
		owner: ADA_OWNS,
		asks: false,
		clears: false,
		pushes: false,
		run: ({ login }) => login.execute(credentials('ada')),
	},
	{
		name: 'logging in with another account',
		owner: ADA_OWNS,
		asks: true,
		clears: true,
		pushes: false,
		run: ({ login }) => login.execute(credentials('bob')),
	},
	{
		name: 'logging in on a device nobody owns',
		owner: undefined,
		asks: true,
		clears: true,
		pushes: false,
		run: ({ login }) => login.execute(credentials('bob')),
	},
	REGISTERING_ON_A_FREE_DEVICE,
	{
		name: 'registering on a device someone owns',
		owner: ADA_OWNS,
		asks: true,
		clears: true,
		pushes: false,
		run: ({ register }) => register.execute(credentials('carol')),
	},
	LOGGING_OUT,
];

const DEVICE_SETTING_ENTITIES: ReadonlySet<Entity> = new Set(
	keysOf(SETTING_ENTITY)
		.filter((type) => 'device' === SETTING_SCOPE[type])
		.map((type) => SETTING_ENTITY[type]),
);

const STORED_ENTITIES = Object.keys(FIXTURES) as readonly StoredEntity[];

function policyOf(entity: Entity): EntityPolicy {
	return ENTITY_POLICY[entity];
}

function losesWork(entity: Entity): boolean {
	const { write, onLogout } = policyOf(entity);

	if ('local-first' === write) {
		return true;
	}

	return 'local-only' === write && 'clear' === onLogout && !DEVICE_SETTING_ENTITIES.has(entity);
}

function isRelevant(entity: StoredEntity, transition: Transition): boolean {
	return 'owner' !== entity || undefined !== transition.owner;
}

function installIndexedDb(): void {
	Object.assign(globalThis, {
		indexedDB: new IDBFactory(),
		IDBCursor,
		IDBDatabase,
		IDBIndex,
		IDBKeyRange,
		IDBObjectStore,
		IDBRequest,
		IDBTransaction,
	});
}

interface Options {
	readonly online?: boolean;
	readonly answer?: boolean;
}

function configure(entity: StoredEntity | null, options: Options = {}) {
	installIndexedDb();

	const sent = new Set<Entity>();
	const sessionStore = {
		user: signal<AuthUser | null>(null),
		login: vi.fn(
			async (request: LoginRequest, beforeAdopting?: (user: AuthUser) => Promise<void>) => {
				await beforeAdopting?.(account(request.username));

				return true;
			},
		),
		register: vi.fn(
			async (request: RegisterRequest, beforeAdopting?: (user: AuthUser) => Promise<void>) => {
				await beforeAdopting?.(account(request.username));

				return true;
			},
		),
		logout: vi.fn(() => Promise.resolve(true)),
	};
	const syncStore = {
		reset: vi.fn(),
		flush: vi.fn(async () => {
			const push = null === entity ? undefined : FIXTURES[entity].push;

			if (false === options.online || undefined === push || null === entity) {
				return;
			}

			await push(TestBed.inject(LocalDataRepository));
			sent.add(entity);
		}),
	};
	const modalStore = {
		open: vi.fn(() =>
			Promise.resolve({
				instance: { onClose$: of(options.answer ?? true) },
				setInput: vi.fn((_name: string, _value: unknown) => undefined),
			}),
		),
	};

	TestBed.resetTestingModule();
	TestBed.configureTestingModule({
		providers: [
			SettingRepository,
			{ provide: SessionStore, useValue: sessionStore },
			{ provide: SyncStore, useValue: syncStore },
			{ provide: ModalStore, useValue: modalStore },
			...STORES.map((token) => ({ provide: token, useValue: { reset: vi.fn() } })),
		],
	});

	return {
		sent,
		sessionStore,
		modalStore,
		db: TestBed.inject(LocalDataRepository),
		settings: TestBed.inject(SettingRepository),
		resettable: TestBed.inject(RESETTABLE_STORES),
		countUnsavedWork: TestBed.inject(CountUnsavedWorkUseCase),
		context: {
			login: TestBed.inject(LoginUseCase),
			logout: TestBed.inject(LogoutUseCase),
			register: TestBed.inject(RegisterUseCase),
		},
	};
}

async function prepare(entity: StoredEntity, transition: Transition, options: Options = {}) {
	const setup = configure(entity, options);

	if (undefined !== transition.owner) {
		await setup.settings.upsertOwner(account(transition.owner.username));
	}

	await FIXTURES[entity].write(setup.db);

	return setup;
}

const CASES = TRANSITIONS.flatMap((transition) =>
	STORED_ENTITIES.filter((entity) => isRelevant(entity, transition)).map(
		(entity) => [transition.name, entity, transition] as const,
	),
);

const MEMORY_CASES = TRANSITIONS.flatMap((transition) =>
	ENTITIES.map((entity) => [transition.name, entity, transition] as const),
);

describe('ENTITY_POLICY, across session changes', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it.each(CASES)('%s leaves %s on the device as its policy says', async (_, entity, transition) => {
		const { db, context } = await prepare(entity, transition);
		const isGone = transition.clears && isClearedOnLogout(entity);

		expect(await transition.run(context)).toBe(true);
		expect(await FIXTURES[entity].present(db)).toBe(isGone ? 0 : FIXTURES[entity].pieces);
	});

	it.each(CASES)(
		'%s sends %s to the API only if its policy pushes it',
		async (_, entity, transition) => {
			const { sent, context } = await prepare(entity, transition);
			const isPushed = transition.pushes && 'push-and-clear' === policyOf(entity).onLogout;

			await transition.run(context);

			expect(sent.has(entity)).toBe(isPushed);
		},
	);

	it.each(CASES)('%s warns about %s only if it would be lost', async (_, entity, transition) => {
		const { modalStore, context } = await prepare(entity, transition);
		const isPushedFirst = transition.pushes && 'local-first' === policyOf(entity).write;
		const isWarned = transition.asks && losesWork(entity) && !isPushedFirst;

		await transition.run(context);

		expect(modalStore.open).toHaveBeenCalledTimes(isWarned ? 1 : 0);
	});

	it.each(MEMORY_CASES)(
		'%s empties the stores holding %s in memory only if its policy clears it',
		async (_, entity, transition) => {
			const { resettable, settings, context } = configure(null);

			if (undefined !== transition.owner) {
				await settings.upsertOwner(account(transition.owner.username));
			}

			await transition.run(context);

			const isReset = transition.clears && isClearedOnLogout(entity);

			for (const store of resettable[entity]) {
				expect(store.reset).toHaveBeenCalledTimes(isReset ? 1 : 0);
			}
		},
	);
});

describe('ENTITY_POLICY, when the last push cannot reach the server', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it.each(STORED_ENTITIES.filter(losesWork))(
		'warns before logging out with %s still here, and keeps it on being turned down',
		async (entity) => {
			const { db, modalStore, sessionStore, context } = await prepare(entity, LOGGING_OUT, {
				online: false,
				answer: false,
			});

			expect(await LOGGING_OUT.run(context)).toBe(false);
			expect(modalStore.open).toHaveBeenCalledTimes(1);
			expect(sessionStore.logout).not.toHaveBeenCalled();
			expect(await FIXTURES[entity].present(db)).toBe(FIXTURES[entity].pieces);
		},
	);
});

describe('ENTITY_POLICY, on registering on a device nobody owns', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it.each(STORED_ENTITIES.filter((entity) => 'adopt' === policyOf(entity).onRegister))(
		'keeps %s waiting to go up to the new account',
		async (entity) => {
			const { countUnsavedWork, context } = await prepare(entity, REGISTERING_ON_A_FREE_DEVICE);

			await REGISTERING_ON_A_FREE_DEVICE.run(context);

			expect((await countUnsavedWork.execute())[entity as UnsavedEntity]).toBeGreaterThan(0);
		},
	);
});
