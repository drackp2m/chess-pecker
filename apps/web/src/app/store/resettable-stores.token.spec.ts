import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	ENTITIES,
	ENTITY_POLICY,
	Entity,
	EntityPolicy,
} from '@app/definition/entity-policy.constant';
import { ActivityStore } from '@app/store/activity.store';
import { AvatarStore } from '@app/store/avatar.store';
import { BookmarkStore } from '@app/store/bookmark.store';
import { FriendStore } from '@app/store/friend.store';
import { GameImportStore } from '@app/store/game-import.store';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { LiveGameStore } from '@app/store/live-game.store';
import { NotificationStore } from '@app/store/notification.store';
import { ProfileStore } from '@app/store/profile.store';
import { ReceivedShareStore } from '@app/store/received-share.store';
import { RESETTABLE_STORES } from '@app/store/resettable-stores.token';
import { SettingStore } from '@app/store/setting.store';
import { ShareStore } from '@app/store/share.store';
import { SyncStore } from '@app/store/sync.store';
import { TrainingStore } from '@app/store/training.store';
import { UnansweredPlayStore } from '@app/store/unanswered-play.store';
import { UserDirectoryStore } from '@app/store/user-directory.store';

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
	SyncStore,
	TrainingStore,
	UnansweredPlayStore,
	UserDirectoryStore,
] as const;

function configure() {
	const stores = STORES.map((token) => ({ token, reset: vi.fn() }));

	TestBed.configureTestingModule({
		providers: stores.map((store) => ({ provide: store.token, useValue: store })),
	});

	return { stores, resettable: TestBed.inject(RESETTABLE_STORES) };
}

function entitiesWhere(predicate: (policy: EntityPolicy) => boolean): readonly Entity[] {
	return ENTITIES.filter((entity) => predicate(ENTITY_POLICY[entity]));
}

describe('RESETTABLE_STORES', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it.each(entitiesWhere(({ onLogout }) => 'keep' === onLogout))(
		'has nothing to empty for %s, which outlives the session',
		(entity) => {
			expect(configure().resettable[entity]).toEqual([]);
		},
	);

	it.each(
		entitiesWhere(({ localData, onLogout }) => 'memory' === localData && 'keep' !== onLogout),
	)('has a store to empty for %s, which lives only in memory', (entity) => {
		expect(configure().resettable[entity].length).toBeGreaterThan(0);
	});

	it('gives every store holding user data to some entity', () => {
		const { resettable, stores } = configure();
		const listed = new Set(Object.values(resettable).flat());

		for (const store of stores) {
			expect(listed.has(store)).toBe(true);
		}
	});
});
