import { Routes } from '@angular/router';

import { resolveI18n } from '@app/guard/i18n.resolver';
import { resolveSection } from '@app/guard/section.resolver';
import { I18n } from '@app/i18n';

export default [
	{
		path: 'board',
		title: I18n.common.BOARD_TITLE,
		data: { back: '/settings' },
		resolve: { i18n: resolveI18n('setting') },
		loadComponent: () =>
			import('./setting-board.page').then(({ SettingBoardPage }) => SettingBoardPage),
	},
	{
		path: '',
		title: I18n.common.SETTINGS,
		resolve: { i18n: resolveI18n('setting'), section: resolveSection('settings') },
		children: [],
	},
] satisfies Routes;
