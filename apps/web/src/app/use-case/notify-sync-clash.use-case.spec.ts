import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TranslationRef } from '@app/definition/i18n.type';
import { NotificationAction } from '@app/definition/service/notification.interface';
import { SyncDiscard } from '@app/definition/sync-discard.type';
import { I18n } from '@app/i18n';
import { LanguageService } from '@app/service/language.service';
import { NotificationService } from '@app/service/notification.service';
import { SyncClashStore } from '@app/store/sync-clash.store';
import { NotifySyncClashUseCase } from '@app/use-case/notify-sync-clash.use-case';

const ATTEMPT = 'local-attempt';

const DISCARD: SyncDiscard = {
	trainingUuid: 'server-training',
	startedAt: new Date('2026-11-20T09:00:00.000Z'),
};

interface NotifyOptions {
	readonly action?: NotificationAction;
	readonly timeout?: number | null;
}

function configure() {
	const notifications = {
		notify: vi.fn((_message: TranslationRef, _options?: NotifyOptions) => 'notice-uuid'),
	};

	TestBed.configureTestingModule({
		providers: [
			{ provide: NotificationService, useValue: notifications },
			{ provide: LanguageService, useValue: { selectedLanguage: signal('es-ES') } },
		],
	});

	const clashes = TestBed.inject(SyncClashStore);

	TestBed.inject(NotifySyncClashUseCase);
	TestBed.tick();

	return { clashes, notifications };
}

describe('NotifySyncClashUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('says nothing while nothing has been discarded', () => {
		const { notifications } = configure();

		expect(notifications.notify).not.toHaveBeenCalled();
	});

	it('says nothing of an attempt the exercise on screen already explains', () => {
		const { clashes, notifications } = configure();

		clashes.show(ATTEMPT);
		clashes.report({ ...DISCARD, clash: { entity: 'attempt', clientRef: ATTEMPT } });
		TestBed.tick();

		expect(notifications.notify).not.toHaveBeenCalled();
	});

	it('names the training by the day it started, and stays until dismissed', () => {
		const { clashes, notifications } = configure();
		const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(
			DISCARD.startedAt,
		);

		clashes.report({ ...DISCARD, clash: { entity: 'cycle', clientRef: 'local-cycle' } });
		TestBed.tick();

		expect(notifications.notify).toHaveBeenCalledTimes(1);
		expect(notifications.notify.mock.calls[0]?.[0]).toEqual({
			key: I18n.common.SYNC_CLASH_DISCARDED,
			params: { date },
		});
		expect(notifications.notify.mock.calls[0]?.[1]?.timeout).toBeNull();
	});

	it('names the game by the day it started', () => {
		const { clashes, notifications } = configure();
		const startedAt = new Date('2026-12-01T09:00:00.000Z');
		const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' }).format(startedAt);

		clashes.report({ gameUuid: 'server-game', startedAt });
		TestBed.tick();

		expect(notifications.notify.mock.calls[0]?.[0]).toEqual({
			key: I18n.common.GAME_SYNC_CLASH_DISCARDED,
			params: { date },
		});
	});

	it('tells of an attempt that clashed once its exercise left the screen', () => {
		const { clashes, notifications } = configure();

		clashes.show(null);
		clashes.report({ ...DISCARD, clash: { entity: 'attempt', clientRef: ATTEMPT } });
		TestBed.tick();

		expect(notifications.notify).toHaveBeenCalledTimes(1);
	});
});
