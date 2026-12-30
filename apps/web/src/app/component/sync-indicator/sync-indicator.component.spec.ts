import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SyncIndicatorComponent } from '@app/component/sync-indicator/sync-indicator.component';
import type { ConnectionPhase } from '@app/definition/session-status.type';
import { I18n } from '@app/i18n';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { NotificationService } from '@app/service/notification.service';
import { SessionStore } from '@app/store/session.store';
import { provideTestingI18n } from '@app/testing/i18n.harness';

function setup(phase: ConnectionPhase) {
	const retry = vi.fn(() => Promise.resolve());

	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			{ provide: SessionStore, useValue: { connectionPhase: signal(phase), retry } },
			{
				provide: ApiSdkService,
				useValue: { isSaving: signal(false), isFetching: signal(false) },
			},
		],
	});

	const { notifications } = TestBed.inject(NotificationService);
	const fixture = TestBed.createComponent(SyncIndicatorComponent);

	fixture.detectChanges();

	const button = (fixture.nativeElement as HTMLElement).querySelector('button');

	return { button, notifications, retry };
}

describe('SyncIndicatorComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('cannot be pressed while the server answers', () => {
		const { button } = setup('idle');

		expect(button).toBeNull();
	});

	it('explains the lost connection once, however many times it is pressed', () => {
		const { button, notifications } = setup('unreachable');

		button?.click();
		button?.click();

		expect(notifications().map(({ message }) => message.key)).toEqual([
			I18n.common.NO_CONNECTION_DETAIL,
		]);
	});

	it('tries again from the notification', () => {
		const { button, notifications, retry } = setup('unreachable');

		button?.click();

		expect(retry).not.toHaveBeenCalled();

		notifications()[0]?.action?.callback();

		expect(retry).toHaveBeenCalledTimes(1);
	});
});
