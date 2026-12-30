import type { ComponentRef } from '@angular/core';
import type { ActivatedRouteSnapshot, DetachedRouteHandle } from '@angular/router';

export type TurnDirection = 'forward' | 'back';

export interface LeftPage {
	readonly column: number;
	readonly url: string;
	readonly routeConfig: ActivatedRouteSnapshot['routeConfig'];
	readonly ref: ComponentRef<unknown>;
}

export interface StackedPage extends LeftPage {
	readonly handle: DetachedRouteHandle;
}

export interface PageTurn {
	readonly direction: TurnDirection;
	readonly left: StackedPage | undefined;
}
