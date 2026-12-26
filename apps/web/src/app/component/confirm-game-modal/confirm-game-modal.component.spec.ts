import { TestBed } from '@angular/core/testing';
import type { GameInvitation } from '@chesspecker/api-definitions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
	ConfirmGameAnswer,
	ConfirmGameModalComponent,
} from '@app/component/confirm-game-modal/confirm-game-modal.component';
import { provideTestingI18n } from '@app/testing/i18n.harness';

const INVITATION: GameInvitation = {
	uuid: 'invitation-1',
	inviter: { uuid: 'uuid-ada', username: 'ada' },
	invitee: { uuid: 'uuid-bob', username: 'bob' },
	inviterColor: null,
	timeControl: '600+2',
	startFen: 'fen',
	rematchOfUuid: null,
	gameUuid: null,
	confirmWithinMs: 30_000,
	createdAt: '2026-12-23T10:00:00.000Z',
};

function createModal() {
	TestBed.configureTestingModule({ providers: [provideTestingI18n()] });

	const fixture = TestBed.createComponent(ConfirmGameModalComponent);
	const answers: ConfirmGameAnswer[] = [];

	fixture.componentInstance.onClose$.subscribe((answer) => {
		answers.push(answer);
	});
	fixture.componentRef.setInput('invitation', INVITATION);
	fixture.componentRef.setInput('deadline', Date.now() + 30_000);

	return { modal: fixture.componentInstance, answers };
}

describe('ConfirmGameModalComponent', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	it('says who is waiting and for which game', () => {
		const { modal } = createModal();

		expect(modal.terms()).toEqual({ username: 'bob', timeControl: '10+2' });
	});

	it('counts down the time left to answer', () => {
		const { modal, answers } = createModal();

		expect(modal.seconds()).toBe('30');

		vi.advanceTimersByTime(12_000);

		expect(modal.seconds()).toBe('18');
		expect(answers).toEqual([]);
	});

	it('closes by itself when the time runs out', () => {
		const { modal, answers } = createModal();

		vi.advanceTimersByTime(31_000);

		expect(modal.seconds()).toBe('0');
		expect(answers).toEqual(['gone']);
	});
});
