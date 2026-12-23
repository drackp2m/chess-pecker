import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AuthUser } from '@chesspecker/api-definitions';
import { firstValueFrom } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';

import { I18n } from '@app/i18n';
import { SavePositionModalComponent } from '@app/page/play/component/save-position-modal/save-position-modal.component';
import { SessionStore } from '@app/store/session.store';
import { provideTestingI18n } from '@app/testing/i18n.harness';

const ada: AuthUser = {
	uuid: 'uuid-ada',
	username: 'ada',
	role: 'registered',
	positionVisibility: 'everyone',
};

interface Options {
	readonly hasSource?: boolean;
	readonly isExplored?: boolean;
	readonly user?: AuthUser;
	readonly isAnonymous?: boolean;
}

function createModal(options: Options = {}) {
	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			{
				provide: SessionStore,
				useValue: {
					user: signal(options.user ?? null),
					isAnonymous: signal(options.isAnonymous ?? false),
				},
			},
		],
	});

	const fixture = TestBed.createComponent(SavePositionModalComponent);

	fixture.componentRef.setInput('hasSource', options.hasSource ?? true);
	fixture.componentRef.setInput('isExplored', options.isExplored ?? false);
	fixture.detectChanges();

	const element = fixture.nativeElement as HTMLElement;

	return {
		fixture,
		element,
		modal: fixture.componentInstance,
		link: element.querySelector<HTMLInputElement>('input[type="checkbox"]'),
		radios: [...element.querySelectorAll<HTMLInputElement>('input[type="radio"]')],
	};
}

describe('SavePositionModalComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('answers nothing at all when it is cancelled', async () => {
		const { modal } = createModal();
		const answer = firstValueFrom(modal.onClose$);

		modal.dismiss();

		await expect(answer).resolves.toBeNull();
	});

	it('offers no link when there is no game to link to', async () => {
		const { modal, link } = createModal({ hasSource: false });
		const answer = firstValueFrom(modal.onClose$);

		modal.confirm();

		expect(link).toBeNull();
		await expect(answer).resolves.toMatchObject({ isLinked: false });
	});

	it('opens linked to the game and with the visibility of the profile', async () => {
		const { modal, link, radios } = createModal();
		const answer = firstValueFrom(modal.onClose$);

		modal.confirm();

		expect(link?.checked).toBe(true);
		expect(radios[0]?.checked).toBe(true);
		await expect(answer).resolves.toEqual({ title: '', isLinked: true, visibility: null });
	});

	it('warns that the moves were explored only while it is linked', () => {
		const { fixture, element, link } = createModal({ isExplored: true });

		expect(element.textContent).toContain(I18n.match.SAVE_POSITION_EXPLORED);

		link?.click();
		fixture.detectChanges();

		expect(element.textContent).not.toContain(I18n.match.SAVE_POSITION_EXPLORED);
	});

	it('explains what nobody means once it is chosen', async () => {
		const { fixture, element, modal, radios } = createModal();
		const answer = firstValueFrom(modal.onClose$);

		expect(element.textContent).not.toContain(I18n.match.VISIBILITY_NOBODY_HINT);

		radios[1]?.click();
		fixture.detectChanges();

		expect(element.textContent).toContain(I18n.match.VISIBILITY_NOBODY_HINT);

		modal.confirm();

		await expect(answer).resolves.toMatchObject({ visibility: 'nobody' });
	});

	it('names the level of the profile only when it is known', () => {
		expect(createModal().modal.profileLabel().params).toBeUndefined();

		TestBed.resetTestingModule();

		expect(createModal({ user: ada }).modal.profileLabel().params).toEqual({ level: 'everyone' });

		TestBed.resetTestingModule();

		expect(createModal({ isAnonymous: true }).modal.profileLabel().params).toEqual({
			level: 'friends',
		});
	});
});
