import { UrlTree } from '@angular/router';

import { SECTIONS } from '@app/definition/section.constant';

export interface SectionPlace {
	readonly index: number;
	readonly isRoot: boolean;
}

export function sectionPlace(url: UrlTree): SectionPlace {
	const segments = url.root.children['primary']?.segments ?? [];
	const path = segments[0]?.path ?? '';
	const index = SECTIONS.findIndex((section) => path === section.path);

	return { index, isRoot: -1 !== index && 1 >= segments.length };
}
