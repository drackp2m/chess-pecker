import { Injectable, inject } from '@angular/core';
import {
	ActivatedRouteSnapshot,
	BaseRouteReuseStrategy,
	DetachedRouteHandle,
} from '@angular/router';

import { PageStackService } from '@app/service/page-stack.service';

@Injectable()
export class RemountRouteReuseStrategy extends BaseRouteReuseStrategy {
	private readonly stack = inject(PageStackService);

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

	override shouldDetach(route: ActivatedRouteSnapshot): boolean {
		return this.stack.isOpen(route);
	}

	override store(route: ActivatedRouteSnapshot, handle: DetachedRouteHandle | null): void {
		if (null === handle) {
			this.stack.giveBack(route);
		} else {
			this.stack.store(handle);
		}
	}

	override shouldAttach(route: ActivatedRouteSnapshot): boolean {
		return undefined !== this.stack.find(route);
	}

	override retrieve(route: ActivatedRouteSnapshot): DetachedRouteHandle | null {
		return this.stack.find(route)?.handle ?? null;
	}
}
