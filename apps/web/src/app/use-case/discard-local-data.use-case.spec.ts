import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
	ENTITIES,
	ENTITY_POLICY,
	Entity,
	EntityPolicy,
} from '@app/definition/entity-policy.constant';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { ActivityStore } from '@app/store/activity.store';
import { AvatarStore } from '@app/store/avatar.store';
import { BookmarkStore } from '@app/store/bookmark.store';
import { FriendStore } from '@app/store/friend.store';
import { ModalStore } from '@app/store/modal.store';
import { NotificationStore } from '@app/store/notification.store';
import { ProfileStore } from '@app/store/profile.store';
import { ReceivedShareStore } from '@app/store/received-share.store';
import { ShareStore } from '@app/store/share.store';
import { SyncStore } from '@app/store/sync.store';
import { TrainingStore } from '@app/store/training.store';
import { UserDirectoryStore } from '@app/store/user-directory.store';
import { DiscardContext, DiscardLocalDataUseCase } from '@app/use-case/discard-local-data.use-case';
import { LocalWorkUseCase } from '@app/use-case/local-work.use-case';
import { SYNC_LOCK, withExclusiveLock } from '@app/util/exclusive-lock';

interface Options {
	readonly hasUnsaved?: boolean;
	readonly answer?: boolean;
}

const LOGGING_IN: DiscardContext = { action: 'log-in', owner: undefined };

const STORES = [
	ActivityStore,
	AvatarStore,
	BookmarkStore,
	FriendStore,
	NotificationStore,
	ProfileStore,
	ReceivedShareStore,
	ShareStore,
	SyncStore,
	TrainingStore,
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

function configure(options: Options = {}) {
	const order: string[] = [];
	const localData = {
		clearUserData: vi.fn(() => {
			order.push('clear');

			return Promise.resolve();
		}),
	};
	const localWork = {
		hasUnsaved: vi.fn(() => Promise.resolve(options.hasUnsaved ?? false)),
	};
	const modalStore = {
		open: vi.fn(() =>
			Promise.resolve({
				instance: { onClose$: of(options.answer ?? false) },
				setInput: vi.fn((_name: string, _value: unknown) => undefined),
			}),
		),
	};
	const stores = STORES.map((token) => ({
		token,
		reset: vi.fn(() => {
			order.push(token.name);
		}),
	}));

	TestBed.configureTestingModule({
		providers: [
			{ provide: LocalDataRepository, useValue: localData },
			{ provide: LocalWorkUseCase, useValue: localWork },
			{ provide: ModalStore, useValue: modalStore },
			...stores.map((store) => ({ provide: store.token, useValue: store })),
		],
	});

	return {
		localData,
		localWork,
		modalStore,
		stores,
		order,
		discard: TestBed.inject(DiscardLocalDataUseCase),
	};
}

function entitiesWhere(predicate: (policy: EntityPolicy) => boolean): readonly Entity[] {
	return ENTITIES.filter((entity) => predicate(ENTITY_POLICY[entity]));
}

describe('DiscardLocalDataUseCase.confirm', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('goes ahead without asking when there is nothing to lose', async () => {
		const { discard, modalStore } = configure();

		expect(await discard.confirm(LOGGING_IN)).toBe(true);
		expect(modalStore.open).not.toHaveBeenCalled();
	});

	it('asks before dropping work that exists only here', async () => {
		const { discard, modalStore } = configure({ hasUnsaved: true, answer: true });

		expect(await discard.confirm(LOGGING_IN)).toBe(true);
		expect(modalStore.open).toHaveBeenCalledTimes(1);
	});

	it('reports the refusal back so the caller can stop', async () => {
		const { discard } = configure({ hasUnsaved: true, answer: false });

		expect(await discard.confirm(LOGGING_IN)).toBe(false);
	});

	it('tells the warning what is being done and whose the device is', async () => {
		const { discard, modalStore } = configure({ hasUnsaved: true, answer: true });

		await discard.confirm({ action: 'register', owner: { uuid: 'uuid-ada', username: 'ada' } });

		const modal = await modalStore.open.mock.results[0]?.value;

		expect(modal?.setInput).toHaveBeenCalledWith('action', 'register');
		expect(modal?.setInput).toHaveBeenCalledWith('owner', 'ada');
	});
});

describe('DiscardLocalDataUseCase.resettable', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it.each(
		entitiesWhere(({ localData, onLogOut }) => 'memory' === localData && 'keep' !== onLogOut),
	)('has a store to empty for %s, which lives only in memory', (entity) => {
		const { discard } = configure();

		expect(discard.resettable[entity].length).toBeGreaterThan(0);
	});

	it.each(entitiesWhere(({ onLogOut }) => 'keep' === onLogOut))(
		'has nothing to empty for %s, which outlives the session',
		(entity) => {
			const { discard } = configure();

			expect(discard.resettable[entity]).toEqual([]);
		},
	);

	it('gives every store holding user data to some entity', () => {
		const { discard, stores } = configure();
		const listed = new Set(Object.values(discard.resettable).flat());

		for (const store of stores) {
			expect(listed.has(store)).toBe(true);
		}
	});
});

describe('DiscardLocalDataUseCase.execute', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('resets the stores after the wipe, not before', async () => {
		const { discard, order } = configure();

		await discard.execute();

		expect(order[0]).toBe('clear');
		expect(order).toHaveLength(1 + STORES.length);
	});

	it('resets every store holding user data once', async () => {
		const { discard, stores } = configure();

		await discard.execute();

		for (const store of stores) {
			expect(store.reset).toHaveBeenCalledTimes(1);
		}
	});
});

describe('DiscardLocalDataUseCase.execute, while a pass holds the sync lock', () => {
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
