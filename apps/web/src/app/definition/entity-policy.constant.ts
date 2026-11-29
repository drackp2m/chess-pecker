import type { StoreNames } from 'idb';

import type { SettingTypeKey } from '@app/definition/model/setting/setting-type.enum';
import type { AppSchema } from '@app/repository/definition/app-schema.interface';
import type { SyncCursorKey } from '@app/repository/definition/sync-cursor-schema.interface';

export interface EntityPolicy {
	readonly localData: 'indexed-db' | 'memory' | 'none';
	readonly write: 'local-first' | 'server' | 'read-only' | 'local-only';
	readonly conflict: 'newest' | 'first-upload' | 'server' | 'none';
	readonly onRegister: 'adopt' | 'none';
	readonly onLogOut: 'push-and-clear' | 'clear' | 'keep';
}

export const ENTITY_POLICY = {
	training: {
		localData: 'indexed-db',
		write: 'local-first',
		conflict: 'first-upload',
		onRegister: 'adopt',
		onLogOut: 'push-and-clear',
	},
	bookmark: {
		localData: 'indexed-db',
		write: 'local-first',
		conflict: 'newest',
		onRegister: 'adopt',
		onLogOut: 'push-and-clear',
	},
	accountSetting: {
		localData: 'indexed-db',
		write: 'local-first',
		conflict: 'newest',
		onRegister: 'adopt',
		onLogOut: 'push-and-clear',
	},
	owner: {
		localData: 'indexed-db',
		write: 'local-only',
		conflict: 'none',
		onRegister: 'none',
		onLogOut: 'clear',
	},
	lastSeenVersion: {
		localData: 'indexed-db',
		write: 'local-only',
		conflict: 'none',
		onRegister: 'none',
		onLogOut: 'keep',
	},
	intro: {
		localData: 'indexed-db',
		write: 'local-only',
		conflict: 'none',
		onRegister: 'none',
		onLogOut: 'keep',
	},
	match: {
		localData: 'indexed-db',
		write: 'local-only',
		conflict: 'none',
		onRegister: 'none',
		onLogOut: 'clear',
	},
	library: {
		localData: 'indexed-db',
		write: 'local-only',
		conflict: 'none',
		onRegister: 'none',
		onLogOut: 'clear',
	},
	sentShare: {
		localData: 'indexed-db',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogOut: 'clear',
	},
	receivedShare: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogOut: 'clear',
	},
	friendship: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogOut: 'clear',
	},
	notification: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogOut: 'clear',
	},
	avatar: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogOut: 'clear',
	},
	activity: {
		localData: 'memory',
		write: 'read-only',
		conflict: 'server',
		onRegister: 'none',
		onLogOut: 'clear',
	},
	catalog: {
		localData: 'indexed-db',
		write: 'read-only',
		conflict: 'server',
		onRegister: 'none',
		onLogOut: 'keep',
	},
} as const satisfies Readonly<Record<string, EntityPolicy>>;

export type Entity = keyof typeof ENTITY_POLICY;

export const ENTITIES = Object.keys(ENTITY_POLICY) as readonly Entity[];

export type LocalStoreName = Exclude<StoreNames<AppSchema>, 'setting' | 'syncCursor'>;

export const LOCAL_STORE_ENTITY = {
	attempt: 'training',
	attemptCursor: 'training',
	attemptDraft: 'training',
	bookmark: 'bookmark',
	calibrationPuzzle: 'training',
	calibrationRound: 'training',
	cycle: 'training',
	cycleItem: 'training',
	match: 'match',
	puzzle: 'catalog',
	puzzleSet: 'library',
	share: 'sentShare',
	training: 'training',
	trainingGoal: 'training',
	trainingPuzzle: 'training',
} as const satisfies Readonly<Record<LocalStoreName, Entity>>;

export const SETTING_ENTITY = {
	THEME: 'accountSetting',
	PAUSE_AFTER_NEXT_TURN: 'accountSetting',
	LANGUAGE: 'accountSetting',
	TIMEZONE: 'accountSetting',
	GENDER: 'accountSetting',
	LAST_SEEN_VERSION: 'lastSeenVersion',
	MOVE_ANIMATION: 'accountSetting',
	MOVE_INPUT: 'accountSetting',
	MOVE_LIFT: 'accountSetting',
	MOVE_SPEED: 'accountSetting',
	SOUND: 'accountSetting',
	INTRO: 'intro',
	BOOKMARK_PROMPT: 'accountSetting',
	OWNER: 'owner',
	ANALYSIS_BAR: 'accountSetting',
	ANALYSIS_DEPTH: 'accountSetting',
} as const satisfies Readonly<Record<SettingTypeKey, Entity>>;

export const SYNC_CURSOR_ENTITY = {
	training: 'training',
	trainingGoal: 'training',
	calibrationRound: 'training',
	calibrationPuzzle: 'training',
	trainingPuzzle: 'training',
	cycle: 'training',
	cycleItem: 'training',
	attempt: 'training',
	catalog: 'catalog',
	share: 'sentShare',
} as const satisfies Readonly<Record<SyncCursorKey, Entity>>;

type Policies = typeof ENTITY_POLICY;

type EntityWhere<P> = { [E in Entity]: Policies[E] extends P ? E : never }[Entity];

type DeviceSettingEntity = Extract<
	(typeof SETTING_ENTITY)[SettingTypeKey],
	EntityWhere<{ readonly write: 'local-only' }>
>;

export type UnsavedEntity = Exclude<
	| EntityWhere<{ readonly write: 'local-first' }>
	| EntityWhere<{ readonly write: 'local-only'; readonly onLogOut: 'clear' }>,
	DeviceSettingEntity
>;

export function isClearedOnLogOut(entity: Entity): boolean {
	return 'keep' !== ENTITY_POLICY[entity].onLogOut;
}

export function keysOf<K extends string>(map: Readonly<Record<K, Entity>>): readonly K[] {
	return Object.keys(map) as K[];
}
