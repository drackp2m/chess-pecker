import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { GameInvitation } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import { RematchComponent } from '@app/page/play/component/rematch/rematch.component';
import { InvitationAnswerService } from '@app/page/play/service/invitation-answer.service';
import { NotificationService } from '@app/service/notification.service';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { INITIAL_FEN } from '@app/testing/game.harness';
import { provideTestingI18n } from '@app/testing/i18n.harness';

function invitation(rematchOfUuid: string | null): GameInvitation {
	return {
		uuid: 'invitation-1',
		inviter: { uuid: 'uuid-bob', username: 'bob' },
		invitee: { uuid: 'uuid-ada', username: 'ada' },
		inviterColor: 'white',
		timeControl: '600',
		startFen: INITIAL_FEN,
		rematchOfUuid,
		gameUuid: null,
		confirmWithinMs: null,
		createdAt: '2026-12-23T10:00:00.000Z',
	};
}

function refusal(message: unknown): HttpErrorResponse {
	return new HttpErrorResponse({ status: 412, error: { message } });
}

function render() {
	const store = {
		received: signal<readonly GameInvitation[]>([]),
		sent: signal<readonly GameInvitation[]>([]),
		isSubmitting: signal(false),
		refresh: vi.fn(() => Promise.resolve()),
		askRematch: vi.fn((_uuid: string) => Promise.resolve()),
	};
	const answers = {
		isWaiting: vi.fn(() => false),
		isBusyFor: vi.fn(() => false),
		canAccept: vi.fn(() => true),
		accept: vi.fn((_invitation: GameInvitation) => Promise.resolve()),
		cancel: vi.fn((_uuid: string) => Promise.resolve()),
	};
	const notify = vi.fn();

	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			{ provide: GameInvitationStore, useValue: store },
			{ provide: InvitationAnswerService, useValue: answers },
			{ provide: NotificationService, useValue: { notify } },
		],
	});

	const fixture = TestBed.createComponent(RematchComponent);
	const element = fixture.nativeElement as HTMLElement;

	fixture.componentRef.setInput('gameUuid', 'game-1');
	fixture.componentRef.setInput('username', 'bob');
	fixture.detectChanges();

	return { fixture, element, store, answers, notify };
}

describe('RematchComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('does not take for a rematch any other invitation', () => {
		const { fixture, element, store } = render();

		store.received.set([invitation(null), invitation('game-0')]);
		fixture.detectChanges();

		expect(element.textContent).toContain(I18n.match.REMATCH);
		expect(element.textContent).not.toContain(I18n.match.REMATCH_RECEIVED);
	});

	it('says that it could not ask', async () => {
		const { fixture, store, notify } = render();

		store.askRematch.mockRejectedValue(new Error('offline'));
		await fixture.componentInstance.ask();

		expect(notify).toHaveBeenCalledWith({ key: I18n.match.INVITATION_ERROR });
	});

	it('says nothing when the rival had just asked', async () => {
		const { fixture, store, notify } = render();

		store.askRematch.mockRejectedValue(refusal({ rematch: 'already asked' }));
		await fixture.componentInstance.ask();

		expect(notify).not.toHaveBeenCalled();
	});

	it('asks for the rematch of the game', async () => {
		const { fixture, store } = render();

		await fixture.componentInstance.ask();

		expect(store.askRematch).toHaveBeenCalledWith('game-1');
	});

	it('lets the one it was sent to accept it', () => {
		const { fixture, element, store, answers } = render();

		store.received.set([invitation('game-1')]);
		fixture.detectChanges();
		[...element.querySelectorAll('button')].at(-1)?.click();

		expect(element.textContent).toContain(I18n.match.REMATCH_RECEIVED);
		expect(answers.accept).toHaveBeenCalledWith(invitation('game-1'));
	});

	it('lets whoever asked take it back', () => {
		const { fixture, element, store, answers } = render();

		store.sent.set([invitation('game-1')]);
		fixture.detectChanges();
		element.querySelector('button')?.click();

		expect(element.textContent).toContain(I18n.match.REMATCH_SENT);
		expect(answers.cancel).toHaveBeenCalledWith('invitation-1');
	});
});
