import { Routes } from '@angular/router';

import { resolveI18n } from '@app/guard/i18n.resolver';
import { resolveSection } from '@app/guard/section.resolver';
import { I18n } from '@app/i18n';
import { GAME_DATA, resolveGame } from '@app/page/play/service/game.resolver';
import { POSITION_DATA, resolvePosition } from '@app/page/play/service/position.resolver';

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
		data: { back: '/play/games', remountOnUuid: true },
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
		path: 'positions/import',
		title: I18n.common.IMPORT_TITLE,
		data: { back: '/play/positions' },
		resolve: { i18n: resolveI18n('match') },
		loadComponent: () => import('./play-import.page').then(({ PlayImportPage }) => PlayImportPage),
	},
	{
		path: 'positions/:uuid',
		title: I18n.common.POSITION_TITLE,
		data: { back: '/play/positions', remountOnUuid: true },
		resolve: { i18n: resolveI18n('match'), [POSITION_DATA]: resolvePosition },
		loadComponent: () =>
			import('./play-position.page').then(({ PlayPositionPage }) => PlayPositionPage),
	},
	{
		path: 'positions',
		title: I18n.common.POSITIONS_TITLE,
		data: { back: '/play' },
		resolve: { i18n: resolveI18n('match') },
		loadComponent: () =>
			import('./play-positions.page').then(({ PlayPositionsPage }) => PlayPositionsPage),
	},
	{
		path: '',
		title: I18n.common.PLAY,
		resolve: { i18n: resolveI18n('match'), section: resolveSection('play') },
		children: [],
	},
] satisfies Routes;
