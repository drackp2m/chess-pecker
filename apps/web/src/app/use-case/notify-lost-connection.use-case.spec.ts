import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import { NotificationService } from '@app/service/notification.service';
import { QuietGameService } from '@app/service/quiet-game.service';
import { ConnectionStore } from '@app/store/connection.store';
import { NotifyLostConnectionUseCase } from '@app/use-case/notify-lost-connection.use-case';

function setup() {
	const lostCount = signal(0);
	const isQuiet = signal(false);
	const notify = vi.fn(() => 'toast');

	TestBed.configureTestingModule({
		providers: [
			{ provide: ConnectionStore, useValue: { lostCount } },
			{ provide: QuietGameService, useValue: { isQuiet } },
			{ provide: NotificationService, useValue: { notify } },
		],
	});
	TestBed.inject(NotifyLostConnectionUseCase);
	TestBed.tick();

	return { lostCount, isQuiet, notify };
}

describe('NotifyLostConnectionUseCase', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('says nothing until the connection is lost', () => {
		const { notify } = setup();

		expect(notify).not.toHaveBeenCalled();
	});

	it('says nothing while it is quiet, nor afterwards', () => {
		const { lostCount, isQuiet, notify } = setup();

		isQuiet.set(true);
		lostCount.set(1);
		TestBed.tick();
		isQuiet.set(false);
		TestBed.tick();

		expect(notify).not.toHaveBeenCalled();
	});

	it('says it each time the connection is lost', () => {
		const { lostCount, notify } = setup();

		lostCount.set(1);
		TestBed.tick();
		lostCount.set(2);
		TestBed.tick();

		expect(notify).toHaveBeenCalledTimes(2);
		expect(notify).toHaveBeenCalledWith(
			{ key: I18n.common.NO_CONNECTION_DETAIL },
			{ isMutable: true },
		);
	});
});
