import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

@Injectable()
export class RemountRouteReuseStrategy extends BaseRouteReuseStrategy {
	override shouldReuseRoute(
		future: ActivatedRouteSnapshot,
		current: ActivatedRouteSnapshot,
	): boolean {
		return (
			super.shouldReuseRoute(future, current) &&
			(true !== future.routeConfig?.data?.['remountOnUuid'] ||
				future.params['uuid'] === current.params['uuid'])
		);
	}
}
