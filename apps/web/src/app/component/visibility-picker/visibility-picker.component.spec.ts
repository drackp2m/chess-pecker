import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AuthUser, Visibility } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it } from 'vitest';

import { VisibilityPickerComponent } from '@app/component/visibility-picker/visibility-picker.component';
import { I18n } from '@app/i18n';
import { SessionStore } from '@app/store/session.store';
import { provideTestingI18n } from '@app/testing/i18n.harness';

const ADA: AuthUser = {
	uuid: 'uuid-ada',
	username: 'ada',
	role: 'registered',
	gameVisibility: 'nobody',
	positionVisibility: 'everyone',
};

interface Options {
	readonly entity?: 'game' | 'position';
	readonly value?: Visibility | null;
	readonly canInherit?: boolean;
	readonly user?: AuthUser;
	readonly isAnonymous?: boolean;
}

function createPicker(options: Options = {}) {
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

	const fixture = TestBed.createComponent(VisibilityPickerComponent);

	fixture.componentRef.setInput('entity', options.entity ?? 'position');
	fixture.componentRef.setInput('label', 'Visibility');
	fixture.componentRef.setInput('nobodyHint', I18n.match.VISIBILITY_NOBODY_HINT);
	fixture.componentRef.setInput('value', options.value ?? null);
	fixture.componentRef.setInput('canInherit', options.canInherit ?? true);
	fixture.detectChanges();

	const element = fixture.nativeElement as HTMLElement;

	return {
		element,
		picker: fixture.componentInstance,
		radios: [...element.querySelectorAll<HTMLInputElement>('input[type="radio"]')],
	};
}

describe('VisibilityPickerComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('offers to follow the profile only where there is one to follow', () => {
		expect(createPicker().radios).toHaveLength(4);

		TestBed.resetTestingModule();

		expect(createPicker({ canInherit: false }).radios).toHaveLength(3);
	});

	it('explains what nobody means only while it is chosen', () => {
		expect(createPicker().element.textContent).not.toContain(I18n.match.VISIBILITY_NOBODY_HINT);

		TestBed.resetTestingModule();

		expect(createPicker({ value: 'nobody' }).element.textContent).toContain(
			I18n.match.VISIBILITY_NOBODY_HINT,
		);
	});

	it('tells what was picked, null being to follow the profile', () => {
		const { picker, radios } = createPicker({ value: 'friends' });
		const picked: (Visibility | null)[] = [];

		picker.picked.subscribe((visibility) => picked.push(visibility));
		radios[1]?.click();
		radios[0]?.click();

		expect(picked).toEqual(['nobody', null]);
	});

	it.each([
		[{}, undefined],
		[{ isAnonymous: true }, { level: 'friends' }],
		[{ user: ADA }, { level: 'everyone' }],
		[{ user: ADA, entity: 'game' as const }, { level: 'nobody' }],
	])('names the level of the profile when it is known: %j', (options, params) => {
		expect(createPicker(options).picker.profileLabel().params).toEqual(params);
	});
});
