import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { GameInvitation, GameInvitations } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { ApiSocketService } from '@app/service/api-socket.service';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { SessionStore } from '@app/store/session.store';

const NONE: GameInvitations = { received: [], sent: [] };

function invitation(over: Partial<GameInvitation> = {}): GameInvitation {
	return {
		uuid: 'invitation-1',
		inviter: { uuid: 'uuid-ada', username: 'ada' },
		invitee: { uuid: 'uuid-bob', username: 'bob' },
		inviterColor: null,
		timeControl: '600',
		startFen: 'fen',
		rematchOfUuid: null,
		gameUuid: null,
		confirmWithinMs: null,
		createdAt: '2026-12-23T10:00:00.000Z',
		...over,
	};
}

function setup(isAuthenticated = true) {
	let change: (() => void) | undefined;

	const list = vi.fn((): Promise<GameInvitations> => Promise.resolve(NONE));
	const answer = vi.fn((_route: string, _options: unknown) =>
		Promise.resolve(invitation({ gameUuid: 'game-1' })),
	);

	TestBed.configureTestingModule({
		providers: [
			{
				provide: ApiSdkService,
				useValue: { GET: { gameInvitation: list }, PATCH: { gameInvitation: answer } },
			},
			{
				provide: ApiSocketService,
				useValue: {
					on: (_event: string, listener: () => void) => {
						change = listener;

						return () => undefined;
					},
				},
			},
			{ provide: SessionStore, useValue: { isAuthenticated: signal(isAuthenticated) } },
		],
	});

	const store = TestBed.inject(GameInvitationStore);

	return { store, list, answer, change: () => change?.() };
}

describe('GameInvitationStore', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
		vi.restoreAllMocks();
	});

	it('asks nothing while nobody is signed in', async () => {
		const { store, list } = setup(false);

		await store.refresh();

		expect(list).not.toHaveBeenCalled();
	});

	it('keeps the last list when a read fails', async () => {
		const { store, list } = setup();

		vi.spyOn(console, 'error').mockImplementation(() => undefined);
		list.mockResolvedValueOnce({ received: [invitation()], sent: [] });
		await store.refresh();
		list.mockRejectedValueOnce(new Error('offline'));
		await store.refresh();

		expect(store.received()).toHaveLength(1);
	});

	it('ignores a read that a later one overtook', async () => {
		const { store, list } = setup();
		let answerFirst!: (invitations: GameInvitations) => void;

		list.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					answerFirst = resolve;
				}),
		);

		const first = store.refresh();

		await store.refresh();
		answerFirst({ received: [invitation()], sent: [] });
		await first;

		expect(store.received()).toEqual([]);
	});

	it('forgets a read that lands after the session was reset', async () => {
		const { store, list } = setup();

		list.mockResolvedValueOnce({ received: [invitation()], sent: [] });

		const reading = store.refresh();

		store.reset();
		await reading;

		expect(store.isEmpty()).toBe(true);
	});

	it('lets a failed answer through and reads the list again', async () => {
		const { store, list, answer } = setup();
		const failure = new Error('gone');

		answer.mockRejectedValueOnce(failure);

		await expect(store.accept('invitation-1')).rejects.toBe(failure);
		expect(store.isSubmitting()).toBe(false);
		expect(list).toHaveBeenCalledTimes(1);
	});

	it('hands back the game an accepted invitation starts', async () => {
		const { store, answer } = setup();

		await expect(store.accept('invitation-1')).resolves.toMatchObject({ gameUuid: 'game-1' });
		expect(answer).toHaveBeenCalledWith('/:uuid/accept', { path: { uuid: 'invitation-1' } });
		expect(store.waiting()).toBeNull();
	});

	it('waits for the inviter when the game is not started yet', async () => {
		const { store, list, answer } = setup();
		const ready = invitation({ confirmWithinMs: 30_000 });

		list.mockResolvedValueOnce({ received: [invitation()], sent: [] });
		await store.refresh();
		list.mockResolvedValueOnce({ received: [ready], sent: [] });
		answer.mockResolvedValueOnce(ready);
		await store.accept('invitation-1');

		expect(store.waiting()).toEqual(ready);
		expect(store.received()).toEqual([ready]);

		store.stopWaiting();

		expect(store.waiting()).toBeNull();
	});

	it('reads the list again when the server says it has changed', () => {
		const { list, change } = setup();

		change();

		expect(list).toHaveBeenCalledTimes(1);
	});
});
