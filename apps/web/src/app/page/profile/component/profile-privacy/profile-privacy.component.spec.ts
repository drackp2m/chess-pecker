import { APP_BASE_HREF } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { AuthUser } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import { ProfilePrivacyComponent } from '@app/page/profile/component/profile-privacy/profile-privacy.component';
import { SessionStore } from '@app/store/session.store';
import { provideTestingI18n } from '@app/testing/i18n.harness';
import {
	CountVisibilityExceptionsUseCase,
	VisibilityExceptionCount,
} from '@app/use-case/count-visibility-exceptions.use-case';
import { UpdateProfileVisibilityUseCase } from '@app/use-case/update-profile-visibility.use-case';

const ADA: AuthUser = {
	uuid: 'uuid-ada',
	username: 'ada',
	role: 'registered',
	gameVisibility: 'friends',
	positionVisibility: 'everyone',
};

async function render(count: VisibilityExceptionCount = { game: 2, position: 0 }) {
	const update = vi.fn(() => Promise.resolve());

	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			provideRouter([]),
			{ provide: APP_BASE_HREF, useValue: '/' },
			{ provide: SessionStore, useValue: { user: signal(ADA), isAnonymous: signal(false) } },
			{ provide: UpdateProfileVisibilityUseCase, useValue: { execute: update } },
			{
				provide: CountVisibilityExceptionsUseCase,
				useValue: { execute: () => Promise.resolve(count) },
			},
		],
	});

	const fixture = TestBed.createComponent(ProfilePrivacyComponent);
	const element = fixture.nativeElement as HTMLElement;

	async function settle(): Promise<void> {
		fixture.detectChanges();
		await new Promise((resolve) => setTimeout(resolve, 0));
		fixture.detectChanges();
	}

	await settle();

	return {
		update,
		settle,
		element,
		radios: [...element.querySelectorAll<HTMLInputElement>('input[type="radio"]')],
	};
}

describe('ProfilePrivacyComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('opens with the two settings of the account', async () => {
		const { radios } = await render();

		expect(radios.map((radio) => radio.checked)).toEqual([false, true, false, false, false, true]);
	});

	it('leads to the exceptions, counted only when the count is known', async () => {
		const { element } = await render({ game: null, position: 3 });
		const links = [...element.querySelectorAll('a')];

		expect(links.map((link) => link.getAttribute('href'))).toEqual([
			'/profile/account/exceptions',
			'/profile/account/exceptions',
		]);
		expect(links[0]?.textContent).toContain(I18n.profile.EXCEPTIONS_VIEW);
		expect(links[1]?.textContent).toContain(I18n.profile.EXCEPTION_COUNT);
	});

	it('goes back to the saved setting and says so when it fails', async () => {
		const { element, update, settle, radios } = await render();

		update.mockRejectedValueOnce(new Error('down'));
		radios[0]?.click();
		await settle();

		expect(radios[1]?.checked).toBe(true);
		expect(element.querySelector('[role="alert"]')?.textContent).toContain(
			I18n.profile.VISIBILITY_SAVE_ERROR,
		);
	});

	it('saves only the setting that changed and says the exceptions stay', async () => {
		const { element, update, settle, radios } = await render();

		radios[3]?.click();
		await settle();

		expect(update.mock.calls).toEqual([[{ positionVisibility: 'nobody' }]]);
		expect(element.querySelector('[role="status"]')?.textContent).toContain(
			I18n.profile.VISIBILITY_SAVED,
		);
	});
});
