import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { Observable, catchError, from, mergeMap, of } from 'rxjs';

import { whenIdle } from '@app/util/when-idle';

@Injectable({
	providedIn: 'root',
})
export class IdlePreloadingStrategy implements PreloadingStrategy {
	private turn: Promise<void> = Promise.resolve();

	preload(_route: Route, load: () => Observable<unknown>): Observable<unknown> {
		this.turn = this.turn.then(whenIdle);

		return from(this.turn).pipe(
			mergeMap(load),
			catchError(() => of(null)),
		);
	}
}
