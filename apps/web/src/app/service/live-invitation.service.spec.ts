import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { GameInvitation } from '@chesspecker/api-definitions';
import { Subject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ConfirmGameAnswer } from '@app/component/confirm-game-modal/confirm-game-modal.component';
import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n } from '@app/i18n';
import { ApiSocketService } from '@app/service/api-socket.service';
import { LiveInvitationService } from '@app/service/live-invitation.service';
import { NotificationService } from '@app/service/notification.service';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { ModalStore } from '@app/store/modal.store';
import { SessionStore } from '@app/store/session.store';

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

const READY = invitation({ confirmWithinMs: 30_000 });

const STARTED = invitation({ gameUuid: 'game-1' });

function refusal(status: number, message: unknown): HttpErrorResponse {
	return new HttpErrorResponse({ status, error: { message } });
}

function fakeModal() {
	const onClose$ = new Subject<ConfirmGameAnswer>();
	let destroyed: () => void = () => undefined;

	return {
		setInput: vi.fn((_name: string, _value: unknown) => undefined),
		onDestroy: (listener: () => void) => {
			destroyed = listener;
		},
		destroy: () => {
			destroyed();
		},
		instance: {
			onClose$,
			close: vi.fn((answer: ConfirmGameAnswer) => {
				onClose$.next(answer);
			}),
		},
	};
}

function setup() {
	const modal = fakeModal();
	const waiting = signal<GameInvitation | null>(null);
	const store = {
		received: signal<readonly GameInvitation[]>([]),
		sent: signal<readonly GameInvitation[]>([]),
		waiting,
		refresh: vi.fn(() => Promise.resolve()),
		find: vi.fn((_uuid: string) => Promise.resolve(invitation())),
		confirm: vi.fn((_uuid: string) => Promise.resolve(STARTED)),
		postpone: vi.fn((_uuid: string) => Promise.resolve()),
		stopWaiting: vi.fn(() => {
			waiting.set(null);
		}),
	};
	const isConnected = signal(false);
	const open = vi.fn((_component: unknown) => Promise.resolve(modal));
	const notify = vi.fn((_message: TranslationRef) => 'notice');
	const navigateByUrl = vi.fn((_url: string) => Promise.resolve(true));

	TestBed.configureTestingModule({
		providers: [
			{ provide: GameInvitationStore, useValue: store },
			{ provide: SessionStore, useValue: { isAuthenticated: signal(true) } },
			{ provide: ApiSocketService, useValue: { isConnected } },
			{ provide: ModalStore, useValue: { open } },
			{ provide: NotificationService, useValue: { notify } },
			{ provide: Router, useValue: { navigateByUrl } },
		],
	});

	const service = TestBed.inject(LiveInvitationService);

	return { service, store, modal, isConnected, open, notify, navigateByUrl };
}

async function settleEffects(): Promise<void> {
	TestBed.tick();
	await vi.advanceTimersByTimeAsync(0);
	TestBed.tick();
}

describe('LiveInvitationService', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.spyOn(console, 'error').mockImplementation(() => undefined);
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it('reads the invitations again when the connection changes', async () => {
		const { store, isConnected } = setup();

		await settleEffects();
		isConnected.set(true);
		await settleEffects();

		expect(store.refresh).toHaveBeenCalledTimes(2);
	});

	describe('whoever invited', () => {
		it('is told when the friend is not waiting any more', async () => {
			const { store, modal, notify, navigateByUrl } = setup();

			store.confirm.mockRejectedValue(refusal(412, { invitee: 'not online' }));
			store.sent.set([READY]);
			await settleEffects();
			modal.instance.close('play');
			await settleEffects();

			expect(notify).toHaveBeenCalledWith({
				key: I18n.common.INVITATION_GONE,
				params: { username: 'bob' },
			});
			expect(navigateByUrl).not.toHaveBeenCalled();
		});

		it('is told when the server does not answer', async () => {
			const { store, modal, notify } = setup();

			store.confirm.mockRejectedValue(new HttpErrorResponse({ status: 0 }));
			store.sent.set([READY]);
			await settleEffects();
			modal.instance.close('play');
			await settleEffects();

			expect(notify).toHaveBeenCalledWith({ key: I18n.common.SERVER_UNREACHABLE });
		});

		it('is not asked while nobody is waiting', async () => {
			const { store, open } = setup();

			store.sent.set([invitation()]);
			await settleEffects();

			expect(open).not.toHaveBeenCalled();
		});

		it('is asked once, however many times the list is read', async () => {
			const { store, modal, open } = setup();

			store.sent.set([READY]);
			await settleEffects();
			store.sent.set([{ ...READY, confirmWithinMs: 20_000 }]);
			await settleEffects();

			expect(open).toHaveBeenCalledTimes(1);
			expect(modal.setInput).toHaveBeenCalledWith('invitation', READY);
		});

		it('opens the game when they confirm', async () => {
			const { store, modal, navigateByUrl } = setup();

			store.sent.set([READY]);
			await settleEffects();
			modal.instance.close('play');
			await settleEffects();

			expect(store.confirm).toHaveBeenCalledWith('invitation-1');
			expect(navigateByUrl).toHaveBeenCalledWith('/play/game/game-1');
		});

		it('leaves it for later when they close the window without answering', async () => {
			const { store, modal } = setup();

			store.sent.set([READY]);
			await settleEffects();
			modal.destroy();
			await settleEffects();

			expect(store.postpone).toHaveBeenCalledWith('invitation-1');
		});

		it('stops being asked when the friend leaves', async () => {
			const { store, modal } = setup();

			store.sent.set([READY]);
			await settleEffects();
			store.sent.set([invitation()]);
			await settleEffects();

			expect(modal.instance.close).toHaveBeenCalledWith('gone');
			expect(store.confirm).not.toHaveBeenCalled();
			expect(store.postpone).not.toHaveBeenCalled();
		});

		it('is asked again the next time the friend accepts', async () => {
			const { store, modal, open } = setup();

			store.sent.set([READY]);
			await settleEffects();
			modal.instance.close('postpone');
			await settleEffects();
			store.sent.set([invitation()]);
			await settleEffects();
			store.sent.set([READY]);
			await settleEffects();

			expect(open).toHaveBeenCalledTimes(2);
		});
	});

	describe('whoever accepted', () => {
		it('is told when the inviter does not confirm', async () => {
			const { store, notify, navigateByUrl } = setup();

			store.received.set([READY]);
			store.waiting.set(READY);
			await settleEffects();
			store.received.set([invitation()]);
			await settleEffects();

			expect(store.waiting()).toBeNull();
			expect(notify).toHaveBeenCalledWith({
				key: I18n.common.INVITATION_UNAVAILABLE,
				params: { username: 'ada' },
			});
			expect(navigateByUrl).not.toHaveBeenCalled();
		});

		it('is told when the inviter cancels', async () => {
			const { store, notify } = setup();

			store.find.mockRejectedValue(refusal(404, { gameinvitation: 'not exists' }));
			store.waiting.set(READY);
			await settleEffects();

			expect(notify).toHaveBeenCalledWith({
				key: I18n.common.INVITATION_UNAVAILABLE,
				params: { username: 'ada' },
			});
		});

		it('keeps waiting until the time runs out', async () => {
			const { store } = setup();

			store.received.set([READY]);
			store.waiting.set(READY);
			await settleEffects();
			await vi.advanceTimersByTimeAsync(30_000);

			expect(store.find).not.toHaveBeenCalled();

			await vi.advanceTimersByTimeAsync(500);

			expect(store.find).toHaveBeenCalledWith('invitation-1');
		});

		it('opens the game once the inviter confirms', async () => {
			const { store, notify, navigateByUrl } = setup();

			store.find.mockResolvedValue(STARTED);
			store.received.set([READY]);
			store.waiting.set(READY);
			await settleEffects();
			store.received.set([]);
			await settleEffects();

			expect(navigateByUrl).toHaveBeenCalledWith('/play/game/game-1');
			expect(notify).not.toHaveBeenCalled();
		});
	});

	describe('stopWaiting', () => {
		it('opens the game when it had already started', async () => {
			const { service, store, navigateByUrl } = setup();

			store.postpone.mockRejectedValue(refusal(412, { invitation: 'already answered' }));
			store.find.mockResolvedValue(STARTED);
			await service.stopWaiting(READY);

			expect(navigateByUrl).toHaveBeenCalledWith('/play/game/game-1');
		});

		it('leaves the invitation pending', async () => {
			const { service, store, notify } = setup();

			store.received.set([READY]);
			store.waiting.set(READY);
			await service.stopWaiting(READY);
			await settleEffects();

			expect(store.waiting()).toBeNull();
			expect(store.postpone).toHaveBeenCalledWith('invitation-1');
			expect(notify).not.toHaveBeenCalled();
		});
	});
});
