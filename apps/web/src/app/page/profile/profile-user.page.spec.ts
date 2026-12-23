import { APP_BASE_HREF } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import type {
	GameDetail,
	ListPage,
	PositionDetail,
	PublicUser,
} from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18n } from '@app/i18n';
import { ProfileUserPage } from '@app/page/profile/profile-user.page';
import { BoardPreferenceService } from '@app/service/board-preference.service';
import { LanguageService } from '@app/service/language.service';
import { PageLoadStore } from '@app/store/page-load.store';
import { SessionStore } from '@app/store/session.store';
import { UserDirectoryStore } from '@app/store/user-directory.store';
import { gameDetail, positionDetail } from '@app/testing/game.harness';
import { provideTestingI18n } from '@app/testing/i18n.harness';
import { GetUserProfileUseCase } from '@app/use-case/get-user-profile.use-case';
import { ListGamesOfUserUseCase } from '@app/use-case/list-games-of-user.use-case';
import { ListPositionsOfUserUseCase } from '@app/use-case/list-positions-of-user.use-case';

const ADA: PublicUser = { uuid: 'uuid-ada', username: 'ada', avatar: null };

interface Answers {
	readonly user?: () => Promise<PublicUser>;
	readonly games?: ListPage<GameDetail>;
	readonly positions?: ListPage<PositionDetail>;
}

const NOTHING = { items: [], hasMore: false };

async function settle(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

function configure({ user, games = NOTHING, positions = NOTHING }: Answers) {
	const getUser = vi.fn(user ?? (() => Promise.resolve(ADA)));
	const listGames = vi.fn((_username: string, _last?: GameDetail) => Promise.resolve(games));
	const listPositions = vi.fn(() => Promise.resolve(positions));
	const paramMap = convertToParamMap({ username: 'ada' });

	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			provideRouter([]),
			{ provide: APP_BASE_HREF, useValue: '/' },
			{ provide: ActivatedRoute, useValue: { snapshot: { paramMap } } },
			{ provide: PageLoadStore, useValue: { track: (work: Promise<unknown>) => work } },
			{ provide: SessionStore, useValue: { user: signal(null) } },
			{ provide: LanguageService, useValue: { selectedLanguage: signal('es-ES') } },
			{ provide: BoardPreferenceService, useValue: { moveSpeed: signal('normal') } },
			{
				provide: UserDirectoryStore,
				useValue: { avatarOf: () => null, request: () => undefined },
			},
			{ provide: GetUserProfileUseCase, useValue: { execute: getUser } },
			{ provide: ListGamesOfUserUseCase, useValue: { execute: listGames } },
			{ provide: ListPositionsOfUserUseCase, useValue: { execute: listPositions } },
		],
	});

	return { getUser, listGames };
}

async function render(answers: Answers = {}) {
	const spies = configure(answers);
	const fixture = TestBed.createComponent(ProfileUserPage);

	fixture.detectChanges();
	await settle();
	fixture.detectChanges();

	return { ...spies, fixture, element: fixture.nativeElement as HTMLElement };
}

describe('ProfileUserPage', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('says there is no such account, and shows no empty lists', async () => {
		const { element } = await render({
			user: () => Promise.reject(new HttpErrorResponse({ status: 404 })),
		});

		expect(element.querySelector('[role="alert"]')?.textContent).toContain(
			I18n.common.NO_SUCH_ACCOUNT,
		);
		expect(element.textContent).not.toContain(I18n.profile.USER_GAMES_NONE);
	});

	it('says it could not load the profile on any other failure', async () => {
		const { element } = await render({ user: () => Promise.reject(new Error('broken')) });

		expect(element.querySelector('[role="alert"]')?.textContent).toContain(
			I18n.profile.USER_LOAD_ERROR,
		);
	});

	it('names the account and says there is nothing to see', async () => {
		const { element, getUser } = await render();

		expect(getUser).toHaveBeenCalledWith('ada');
		expect(element.textContent).toContain('ada');
		expect(element.textContent).toContain(I18n.profile.USER_GAMES_NONE);
		expect(element.textContent).toContain(I18n.profile.USER_POSITIONS_NONE);
		expect(element.querySelector('button')).toBeNull();
	});

	it('links to the games and the positions it lists', async () => {
		const { element } = await render({
			games: { items: [gameDetail({ uuid: 'game-a' })], hasMore: false },
			positions: { items: [positionDetail({ uuid: 'position-a' })], hasMore: false },
		});
		const links = [...element.querySelectorAll('a')].map((link) => link.getAttribute('href'));

		expect(links).toStrictEqual(['/play/game/game-a', '/play/positions/position-a']);
	});

	it('asks for the games after the last one shown', async () => {
		const last = gameDetail({ uuid: 'game-a' });
		const { element, listGames } = await render({ games: { items: [last], hasMore: true } });

		listGames.mockResolvedValueOnce({ items: [gameDetail({ uuid: 'game-b' })], hasMore: false });
		element.querySelector('button')?.click();
		await settle();

		expect(listGames).toHaveBeenLastCalledWith('ada', last);
	});
});
