import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import { GameVisibilityComponent } from '@app/page/play/component/game-visibility/game-visibility.component';
import { SessionStore } from '@app/store/session.store';
import { SyncStore } from '@app/store/sync.store';
import { provideTestingI18n } from '@app/testing/i18n.harness';
import {
	GetGameVisibilityUseCase,
	OwnGameVisibility,
} from '@app/use-case/get-game-visibility.use-case';
import { UpdateGameVisibilityUseCase } from '@app/use-case/update-game-visibility.use-case';

const INHERITED: OwnGameVisibility = { kind: 'ready', visibility: null };

async function render(own: OwnGameVisibility, isAuthenticated = true) {
	const get = vi.fn(() => Promise.resolve(own));
	const update = vi.fn(() => Promise.resolve({ visibility: null }));
	const pending = signal(1);

	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			{
				provide: SessionStore,
				useValue: {
					user: signal(null),
					isAnonymous: signal(!isAuthenticated),
					isAuthenticated: signal(isAuthenticated),
				},
			},
			{ provide: SyncStore, useValue: { pending, isSyncing: signal(false) } },
			{ provide: GetGameVisibilityUseCase, useValue: { execute: get } },
			{ provide: UpdateGameVisibilityUseCase, useValue: { execute: update } },
		],
	});

	const fixture = TestBed.createComponent(GameVisibilityComponent);
	const element = fixture.nativeElement as HTMLElement;

	async function settle(): Promise<void> {
		fixture.detectChanges();
		await new Promise((resolve) => setTimeout(resolve, 0));
		fixture.detectChanges();
	}

	fixture.componentRef.setInput('uuid', 'game-1');
	await settle();

	return {
		get,
		update,
		pending,
		settle,
		element,
		radios: () => [...element.querySelectorAll<HTMLInputElement>('input[type="radio"]')],
	};
}

describe('GameVisibilityComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('does not ask without a session', async () => {
		const { get, element } = await render(INHERITED, false);

		expect(get).not.toHaveBeenCalled();
		expect(element.textContent.trim()).toBe('');
	});

	it('shows nothing when there is nothing to choose', async () => {
		const { element } = await render({ kind: 'unavailable' });

		expect(element.textContent.trim()).toBe('');
	});

	it('lets the viewer choose as soon as the game has gone up', async () => {
		const { get, element, pending, settle, radios } = await render({ kind: 'waiting' });

		expect(element.textContent).toContain(I18n.match.GAME_VISIBILITY_WAITING);

		get.mockResolvedValueOnce(INHERITED);
		pending.set(0);
		await settle();

		expect(element.textContent).not.toContain(I18n.match.GAME_VISIBILITY_WAITING);
		expect(radios()[0]?.checked).toBe(true);
	});

	it('goes back to what was saved and says so when the change fails', async () => {
		const { element, update, settle, radios } = await render(INHERITED);

		update.mockRejectedValueOnce(new Error('down'));
		radios()[1]?.click();
		await settle();

		expect(radios()[0]?.checked).toBe(true);
		expect(element.querySelector('[role="alert"]')?.textContent).toContain(
			I18n.match.VISIBILITY_SAVE_ERROR,
		);
	});

	it('saves the level that was picked', async () => {
		const { update, settle, radios } = await render(INHERITED);

		radios()[1]?.click();
		await settle();

		expect(update).toHaveBeenCalledWith('game-1', 'nobody');
		expect(radios()[1]?.checked).toBe(true);
	});
});
