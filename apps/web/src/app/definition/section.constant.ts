export type SectionId = 'home' | 'play' | 'training' | 'profile' | 'settings';

export interface Section {
	readonly id: SectionId;
	readonly path: string;
}

export const SECTIONS: readonly Section[] = [
	{ id: 'home', path: '' },
	{ id: 'play', path: 'play' },
	{ id: 'training', path: 'training' },
	{ id: 'profile', path: 'profile' },
	{ id: 'settings', path: 'settings' },
];

export const SECTION_SCROLLER = '.section-column, .section-track > ng-component';
