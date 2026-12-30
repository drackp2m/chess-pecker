import type { ActivatedRouteSnapshot } from '@angular/router';

import type { TurnDirection } from '@app/definition/page-turn.interface';

export interface PageStop {
	readonly path: string;
	readonly back: string | null;
	readonly isRoot: boolean;
}

export function pageUrl(route: ActivatedRouteSnapshot): string {
	const path = route.pathFromRoot.flatMap(({ url }) => url).join('/');
	const query = new URLSearchParams(route.queryParams).toString();

	return '' === query ? `/${path}` : `/${path}?${query}`;
}

export function pathOf(url: string): string {
	return url.split(/[?#]/, 1)[0] ?? '';
}

export function turnDirection(from: PageStop, to: PageStop, isKnown: boolean): TurnDirection {
	if (from.isRoot || to.isRoot) {
		return to.isRoot ? 'back' : 'forward';
	}

	if (from.back === to.path) {
		return 'back';
	}

	return isKnown && to.back !== from.path ? 'back' : 'forward';
}
