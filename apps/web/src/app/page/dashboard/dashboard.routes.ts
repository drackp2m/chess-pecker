import { Routes } from '@angular/router';

import { resolveI18n } from '@app/guard/i18n.resolver';
import { resolveSection } from '@app/guard/section.resolver';

export default [
	{
		path: '',
		title: '',
		resolve: { i18n: resolveI18n('dashboard', 'training'), section: resolveSection('home') },
		children: [],
	},
] satisfies Routes;
