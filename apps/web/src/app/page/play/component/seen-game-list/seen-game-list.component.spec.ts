import { APP_BASE_HREF } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { GameDetail } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it } from 'vitest';

import { I18n } from '@app/i18n';
import { SeenGameListComponent } from '@app/page/play/component/seen-game-list/seen-game-list.component';
import { LanguageService } from '@app/service/language.service';
import { SessionStore } from '@app/store/session.store';
import { SERVER_GAME, gameDetail } from '@app/testing/game.harness';
import { provideTestingI18n } from '@app/testing/i18n.harness';

function render(games: readonly GameDetail[]): HTMLElement {
	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			provideRouter([]),
			{ provide: APP_BASE_HREF, useValue: '/' },
			{ provide: SessionStore, useValue: { user: signal(null) } },
			{ provide: LanguageService, useValue: { selectedLanguage: signal('es-ES') } },
		],
	});

	const fixture = TestBed.createComponent(SeenGameListComponent);

	fixture.componentRef.setInput('games', games);
	fixture.detectChanges();

	return fixture.nativeElement as HTMLElement;
}

describe('SeenGameListComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('dates a game by the day it was created', () => {
		expect(render([gameDetail()]).textContent).toContain('1 dic 2026');
	});

	it('dates an imported game by the day its file says', () => {
		const text = render([
			gameDetail({ kind: 'imported', headers: { Date: '2024.03.05' } }),
		]).textContent;

		expect(text).toContain('5 mar 2024');
		expect(text).not.toContain('2026');
	});

	it('says who won and not whether the viewer did, and links to the game', () => {
		const element = render([
			gameDetail({ status: 'over', result: '1-0', termination: 'checkmate' }),
		]);

		expect(element.textContent).toContain(I18n.match.LOCAL_WINNER);
		expect(element.querySelector('a')?.getAttribute('href')).toBe(`/play/game/${SERVER_GAME}`);
	});
});
