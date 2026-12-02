import { Routes } from '@angular/router';

import { resolveI18n } from '@app/guard/i18n.resolver';
import { I18n } from '@app/i18n';
import { GAME_DATA, resolveGame } from '@app/page/play/service/game.resolver';

export default [
	{
		path: 'new',
		title: I18n.common.NEW_GAME_TITLE,
		data: { back: '/play' },
		resolve: { i18n: resolveI18n('match') },
		loadComponent: () => import('./play-new.page').then(({ PlayNewPage }) => PlayNewPage),
	},
	{
		path: 'game/:uuid',
		title: I18n.common.MATCH,
		data: { back: '/play/games' },
		resolve: { i18n: resolveI18n('match'), [GAME_DATA]: resolveGame },
		loadComponent: () => import('./play-game.page').then(({ PlayGamePage }) => PlayGamePage),
	},
	{
		path: 'games',
		title: I18n.common.GAMES_TITLE,
		data: { back: '/play' },
		resolve: { i18n: resolveI18n('match') },
		loadComponent: () => import('./play-games.page').then(({ PlayGamesPage }) => PlayGamesPage),
	},
	{
		path: '',
		title: I18n.common.PLAY,
		resolve: { i18n: resolveI18n('match') },
		loadComponent: () => import('./play.page').then(({ PlayPage }) => PlayPage),
	},
] satisfies Routes;
