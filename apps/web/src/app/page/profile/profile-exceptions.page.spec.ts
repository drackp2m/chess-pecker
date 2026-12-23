import { APP_BASE_HREF } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CountedPage, GameDetail } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import { ProfileExceptionsPage } from '@app/page/profile/profile-exceptions.page';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { BoardPreferenceService } from '@app/service/board-preference.service';
import { LanguageService } from '@app/service/language.service';
import { PageLoadStore } from '@app/store/page-load.store';
import { SessionStore } from '@app/store/session.store';
import { gameDetail, positionRow } from '@app/testing/game.harness';
import { provideTestingI18n } from '@app/testing/i18n.harness';
import { ListGameExceptionsUseCase } from '@app/use-case/list-game-exceptions.use-case';
import { ListPositionExceptionsUseCase } from '@app/use-case/list-position-exceptions.use-case';
import { UpdateGameVisibilityUseCase } from '@app/use-case/update-game-visibility.use-case';
import { UpdatePositionVisibilityUseCase } from '@app/use-case/update-position-visibility.use-case';

const NO_GAMES: CountedPage<GameDetail> = { items: [], hasMore: false, total: 0 };

const GAME = gameDetail({ uuid: 'game-a', visibility: 'nobody' });

function pageOf(items: readonly GameDetail[], hasMore = false): CountedPage<GameDetail> {
	return { items, hasMore, total: items.length };
}

interface Answers {
	readonly games?: () => Promise<CountedPage<GameDetail>>;
	readonly positions?: readonly PositionRow[];
}

function configure({ games, positions = [] }: Answers) {
	const listGames = vi.fn(games ?? (() => Promise.resolve(NO_GAMES)));
	const updateGame = vi.fn(() => Promise.resolve());
	const updatePosition = vi.fn(() => Promise.resolve());

	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			provideRouter([]),
			{ provide: APP_BASE_HREF, useValue: '/' },
			{ provide: PageLoadStore, useValue: { track: (work: Promise<unknown>) => work } },
			{ provide: SessionStore, useValue: { user: signal(null) } },
			{ provide: LanguageService, useValue: { selectedLanguage: signal('es-ES') } },
			{ provide: BoardPreferenceService, useValue: { moveSpeed: signal('normal') } },
			{ provide: ListGameExceptionsUseCase, useValue: { execute: listGames } },
			{
				provide: ListPositionExceptionsUseCase,
				useValue: { execute: () => Promise.resolve(positions) },
			},
			{ provide: UpdateGameVisibilityUseCase, useValue: { execute: updateGame } },
			{ provide: UpdatePositionVisibilityUseCase, useValue: { execute: updatePosition } },
		],
	});

	return { listGames, updateGame, updatePosition };
}

async function render(answers: Answers = {}) {
	const spies = configure(answers);
	const fixture = TestBed.createComponent(ProfileExceptionsPage);
	const element = fixture.nativeElement as HTMLElement;

	async function settle(): Promise<void> {
		fixture.detectChanges();
		await new Promise((resolve) => setTimeout(resolve, 0));
		fixture.detectChanges();
	}

	await settle();

	return { ...spies, settle, element };
}

describe('ProfileExceptionsPage', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('says that everything follows the profile when there are none', async () => {
		const { element } = await render();

		expect(element.textContent).toContain(I18n.profile.EXCEPTION_GAMES_NONE);
		expect(element.textContent).toContain(I18n.profile.EXCEPTION_POSITIONS_NONE);
	});

	it('still lists the positions when the games cannot be loaded', async () => {
		const { element } = await render({
			games: () => Promise.reject(new Error('down')),
			positions: [positionRow({ visibility: 'friends' })],
		});

		expect(element.querySelector('[role="alert"]')?.textContent).toContain(
			I18n.profile.EXCEPTION_GAMES_ERROR,
		);
		expect(element.textContent).not.toContain(I18n.profile.EXCEPTION_GAMES_NONE);
		expect(element.textContent).toContain(I18n.match.VISIBILITY_FRIENDS);
	});

	it('links to each exception and tells its level', async () => {
		const { element } = await render({
			games: () => Promise.resolve(pageOf([GAME])),
			positions: [positionRow({ uuid: 'position-a', visibility: 'everyone' })],
		});
		const links = [...element.querySelectorAll('a')].map((link) => link.getAttribute('href'));

		expect(links).toEqual(['/play/game/game-a', '/play/positions/position-a']);
		expect(element.textContent).toContain(I18n.match.VISIBILITY_NOBODY);
		expect(element.textContent).toContain(I18n.match.VISIBILITY_EVERYONE);
	});

	it('keeps the exception in the list and says so when it cannot be taken off', async () => {
		const { element, settle, updateGame } = await render({
			games: () => Promise.resolve(pageOf([GAME])),
		});

		updateGame.mockRejectedValueOnce(new Error('down'));
		element.querySelector('button')?.click();
		await settle();

		expect(element.querySelector('[role="alert"]')?.textContent).toContain(
			I18n.profile.EXCEPTION_INHERIT_ERROR,
		);
		expect(element.querySelectorAll('a')).toHaveLength(1);
	});

	it('takes a game off the list, and brings more when it was the last one shown', async () => {
		const { element, settle, listGames, updateGame } = await render({
			games: () => Promise.resolve(pageOf([GAME], true)),
		});

		const next = gameDetail({ uuid: 'game-b', visibility: 'friends' });

		listGames.mockResolvedValueOnce(pageOf([next]));
		element.querySelector('button')?.click();
		await settle();

		expect(updateGame).toHaveBeenCalledWith('game-a', null);
		expect(listGames).toHaveBeenLastCalledWith(undefined);
		expect(element.querySelector('a')?.getAttribute('href')).toBe('/play/game/game-b');
	});

	it('takes a position off the list', async () => {
		const { element, settle, updatePosition } = await render({
			positions: [positionRow({ visibility: 'nobody' })],
		});

		element.querySelector('button')?.click();
		await settle();

		expect(updatePosition).toHaveBeenCalledWith('position-1', null);
		expect(element.textContent).toContain(I18n.profile.EXCEPTION_POSITIONS_NONE);
	});
});
