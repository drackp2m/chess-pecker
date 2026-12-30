import { Type } from '@angular/core';

import { SectionId } from '@app/definition/section.constant';

export const SECTION_PAGE: Readonly<Record<SectionId, () => Promise<Type<unknown>>>> = {
	home: () =>
		import('@app/page/dashboard/dashboard.page').then(({ DashboardPage }) => DashboardPage),
	play: () => import('@app/page/play/play.page').then(({ PlayPage }) => PlayPage),
	training: () =>
		import('@app/page/training/training.page').then(({ TrainingPage }) => TrainingPage),
	profile: () => import('@app/page/profile/profile.page').then(({ ProfilePage }) => ProfilePage),
	settings: () => import('@app/page/setting/setting.page').then(({ SettingPage }) => SettingPage),
};
