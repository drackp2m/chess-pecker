import type { StoreNames } from 'idb';

import type { SettingTypeKey } from '@app/definition/model/setting/setting-type.enum';
import type { AppSchema } from '@app/repository/definition/app-schema.interface';
import type { SyncCursorKey } from '@app/repository/definition/sync-cursor-schema.interface';

export interface EntityPolicy {
	readonly localData: 'indexed-db' | 'memory' | 'none';
	readonly write: 'local-first' | 'server' | 'read-only' | 'local-only';
	readonly conflict: 'newest' | 'first-upload' | 'server' | 'none';
	readonly onRegister: 'adopt' | 'none';
	readonly onLogout: 'push-and-clear' | 'clear' | 'keep';
}

export const ENTITY_POLICY = {
	training: {
		localData: 'indexed-db',
		write: 'local-first',
		conflict: 'first-upload',
		onRegister: 'adopt',
		onLogout: 'push-and-clear',
	},
	bookmark: {
		localData: 'indexed-db',
		write: 'local-first',
		conflict: 'newest',
		onRegister: 'adopt',
		onLogout: 'push-and-clear',
	},
	accountSetting: {
		localData: 'indexed-db',
		write: 'local-first',
		conflict: 'newest',
		onRegister: 'adopt',
		onLogout: 'push-and-clear',
	},
	owner: {
		localData: 'indexed-db',
		write: 'local-only',
		conflict: 'none',
		onRegister: 'none',
		onLogout: 'clear',
	},
	lastSeenVersion: {
		localData: 'indexed-db',
		write: 'local-only',
		conflict: 'none',
		onRegister: 'none',
		onLogout: 'keep',
	},
	intro: {
		localData: 'indexed-db',
		write: 'local-only',
		conflict: 'none',
		onRegister: 'none',
		onLogout: 'keep',
	},
	game: {
		localData: 'indexed-db',
		write: 'local-first',
		conflict: 'first-upload',
		onRegister: 'adopt',
		onLogout: 'push-and-clear',
	},
	position: {
		localData: 'indexed-db',
		write: 'local-first',
		conflict: 'newest',
		onRegister: 'adopt',
		onLogout: 'push-and-clear',
	},
	library: {
		localData: 'indexed-db',
		write: 'local-only',
		conflict: 'none',
		onRegister: 'none',
		onLogout: 'clear',
	},
	sentShare: {
		localData: 'indexed-db',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'clear',
	},
	receivedShare: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'clear',
	},
	friendship: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'clear',
	},
	gameInvitation: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'clear',
	},
	friendGame: {
		localData: 'indexed-db',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'clear',
	},
	liveGame: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'clear',
	},
	notification: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'clear',
	},
	avatar: {
		localData: 'memory',
		write: 'server',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'clear',
	},
	activity: {
		localData: 'memory',
		write: 'read-only',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'clear',
	},
	catalog: {
		localData: 'indexed-db',
		write: 'read-only',
		conflict: 'server',
		onRegister: 'none',
		onLogout: 'keep',
	},
} as const satisfies Readonly<Record<string, EntityPolicy>>;

export type Entity = keyof typeof ENTITY_POLICY;

export const ENTITIES = Object.keys(ENTITY_POLICY) as readonly Entity[];

export type LocalStoreName = Exclude<StoreNames<AppSchema>, 'setting' | 'syncCursor'>;

export const LOCAL_STORE_ENTITY = {
	attempt: 'training',
	attemptCursor: 'training',
	attemptDraft: 'training',
	calibrationRound: 'training',
	cycle: 'training',
	friendGame: 'friendGame',
	game: 'game',
	position: 'position',
	puzzle: 'catalog',
	puzzleBookmark: 'bookmark',
	puzzleSet: 'library',
	share: 'sentShare',
	training: 'training',
	trainingGoal: 'training',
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
	AVOID_DISTRACTIONS: 'accountSetting',
	BOARD_MATERIAL: 'accountSetting',
	BOARD_COLOR: 'accountSetting',
	BOARD_PATTERN_WHOLE: 'accountSetting',
	BOARD_SEED_MODE: 'accountSetting',
	BOARD_SEED: 'accountSetting',
	PIECE_SET: 'accountSetting',
	PIECE_MATERIAL: 'accountSetting',
	BOARD_HIGHLIGHT: 'accountSetting',
	MOVE_HIGHLIGHT: 'accountSetting',
	MISTAKE_HIGHLIGHT: 'accountSetting',
} as const satisfies Readonly<Record<SettingTypeKey, Entity>>;

export const SYNC_CURSOR_ENTITY = {
	training: 'training',
	trainingGoal: 'training',
	calibrationRound: 'training',
	cycle: 'training',
	attempt: 'training',
	catalog: 'catalog',
	share: 'sentShare',
	game: 'game',
	friendGame: 'friendGame',
	position: 'position',
} as const satisfies Readonly<Record<SyncCursorKey, Entity>>;

type Policies = typeof ENTITY_POLICY;

type EntityWhere<P> = { [E in Entity]: Policies[E] extends P ? E : never }[Entity];

type DeviceSettingEntity = Extract<
	(typeof SETTING_ENTITY)[SettingTypeKey],
	EntityWhere<{ readonly write: 'local-only' }>
>;

export type UnsavedEntity = Exclude<
	| EntityWhere<{ readonly write: 'local-first' }>
	| EntityWhere<{ readonly write: 'local-only'; readonly onLogout: 'clear' }>,
	DeviceSettingEntity
>;

export function isClearedOnLogout(entity: Entity): boolean {
	return 'keep' !== ENTITY_POLICY[entity].onLogout;
}

export function keysOf<K extends string>(map: Readonly<Record<K, Entity>>): readonly K[] {
	return Object.keys(map) as K[];
}
