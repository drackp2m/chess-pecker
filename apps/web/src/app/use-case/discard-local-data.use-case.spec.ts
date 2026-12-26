import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LocalDataRepository } from '@app/repository/local-data.repository';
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
import { SettingStore } from '@app/store/setting.store';
import { ShareStore } from '@app/store/share.store';
import { SyncStore } from '@app/store/sync.store';
import { TrainingStore } from '@app/store/training.store';
import { UnansweredPlayStore } from '@app/store/unanswered-play.store';
import { UserDirectoryStore } from '@app/store/user-directory.store';
import { DiscardLocalDataUseCase } from '@app/use-case/discard-local-data.use-case';
import { SYNC_LOCK, withExclusiveLock } from '@app/util/exclusive-lock';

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

function holdSyncLock(): () => void {
	let release: () => void = () => undefined;
	const held = new Promise<void>((resolve) => {
		release = resolve;
	});

	void withExclusiveLock(SYNC_LOCK, () => held);

	return () => {
		release();
	};
}

function nextTask(): Promise<void> {
	return new Promise((resolve) => {
		setTimeout(() => {
			resolve();
		}, 0);
	});
}

function configure(clearFails = false) {
	const order: string[] = [];
	const localData = {
		clearUserData: vi.fn(() => {
			if (clearFails) {
				return Promise.reject(new Error('database closed'));
			}

			order.push('clear');

			return Promise.resolve();
		}),
	};
	const stores = STORES.map((token) => ({
		token,
		reset: vi.fn(() => {
			order.push(token.name);
		}),
		...(GameImportStore === token ? { stop: () => order.push('stop') } : {}),
	}));

	TestBed.configureTestingModule({
		providers: [
			{ provide: LocalDataRepository, useValue: localData },
			...stores.map((store) => ({ provide: store.token, useValue: store })),
		],
	});

	return {
		localData,
		stores,
		order,
		discard: TestBed.inject(DiscardLocalDataUseCase),
	};
}

describe('DiscardLocalDataUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('leaves every store as it was when the wipe fails', async () => {
		const { discard, stores } = configure(true);

		await expect(discard.execute()).rejects.toThrow('database closed');
		expect(stores.every((store) => 0 === store.reset.mock.calls.length)).toBe(true);
	});

	it('stops what is still writing before the wipe, and resets the stores after it', async () => {
		const { discard, order } = configure();

		await discard.execute();

		expect(order.slice(0, 2)).toEqual(['stop', 'clear']);
		expect(order).toHaveLength(2 + STORES.length);
	});

	it('resets every store holding user data once', async () => {
		const { discard, stores } = configure();

		await discard.execute();

		for (const store of stores) {
			expect(store.reset).toHaveBeenCalledTimes(1);
		}
	});
});

describe('DiscardLocalDataUseCase, while a pass holds the sync lock', () => {
	let releasePass: () => void = () => undefined;

	afterEach(() => {
		releasePass();
		TestBed.resetTestingModule();
	});

	it('waits for the pass holding the sync lock before wiping', async () => {
		const { discard, localData, stores } = configure();

		releasePass = holdSyncLock();

		const wiping = discard.execute();

		await nextTask();

		expect(localData.clearUserData).not.toHaveBeenCalled();
		expect(stores.every((store) => 0 === store.reset.mock.calls.length)).toBe(true);

		releasePass();
		await wiping;
	});

	it('wipes as soon as the pass lets the lock go', async () => {
		const { discard, localData } = configure();

		releasePass = holdSyncLock();

		const wiping = discard.execute();

		releasePass();
		await wiping;

		expect(localData.clearUserData).toHaveBeenCalledTimes(1);
	});
});
