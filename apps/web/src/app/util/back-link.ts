import type { ActivatedRouteSnapshot } from '@angular/router';

import type { RouteBack } from '@app/definition/route-back.type';

export function backLinkOf(root: ActivatedRouteSnapshot): string | null {
	let params: Record<string, string> = {};
	let back: RouteBack | null = null;

	for (let route: ActivatedRouteSnapshot | null = root; null !== route; route = route.firstChild) {
		params = { ...params, ...route.params };
		back = readBack(route) ?? back;
	}

	if (null === back) {
		return null;
	}

	return 'string' === typeof back ? back : back(params);
}

function readBack(route: ActivatedRouteSnapshot): RouteBack | null {
	const back: unknown = route.routeConfig?.data?.['back'];

	return 'string' === typeof back || 'function' === typeof back ? (back as RouteBack) : null;
}
