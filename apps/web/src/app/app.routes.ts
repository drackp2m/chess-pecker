import { Routes } from '@angular/router';

import { anonymousGuard } from '@app/guard/anonymous.guard';
import { introGuard } from '@app/guard/intro.guard';
import { MainLayout } from '@app/layout/main/main.layout';

export const APP_ROUTES: Routes = [
	{
		path: 'intro',
		loadChildren: () => import('./page/intro/intro.routes'),
	},
	{
		path: '',
		component: MainLayout,
		canActivate: [introGuard],
		children: [
			{
				path: '',
				loadChildren: () => import('./page/dashboard/dashboard.routes'),
			},
			{
				path: 'register',
				canActivate: [anonymousGuard],
				loadChildren: () => import('./page/auth/register.routes'),
			},
			{
				path: 'login',
				canActivate: [anonymousGuard],
				loadChildren: () => import('./page/auth/login.routes'),
			},
			{
				path: 'training',
				loadChildren: () => import('./page/training/training.routes'),
			},
			{
				path: 'puzzles',
				loadChildren: () => import('./page/puzzle/puzzle.routes'),
			},
			{
				path: 'profile',
				loadChildren: () => import('./page/profile/profile.routes'),
			},
			{
				path: 'play',
				loadChildren: () => import('./page/play/play.routes'),
			},
			{
				path: 'match',
				redirectTo: 'play',
			},
			{
				path: 'settings',
				loadChildren: () => import('./page/setting/setting.routes'),
			},
		],
	},
	{
		path: '**',
		redirectTo: '',
	},
];
