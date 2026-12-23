import { Injector, inject, runInInjectionContext } from '@angular/core';
import { ActivatedRoute, RedirectCommand, ResolveFn, Router } from '@angular/router';

import { settledSessionStatus } from '@app/guard/settled-session-status';
import { OpenGameUseCase, OpenedGame } from '@app/use-case/open-game.use-case';

export const GAME_DATA = 'game';

export const resolveGame: ResolveFn<OpenedGame | RedirectCommand> = async (route) => {
	const openGameUseCase = inject(OpenGameUseCase);
	const router = inject(Router);
	const injector = inject(Injector);
	const uuid = route.paramMap.get('uuid') ?? '';
	const via = route.queryParamMap.get('via') ?? undefined;

	const opened = await openGameUseCase.execute(uuid, via);

	if (undefined === opened) {
		return new RedirectCommand(router.parseUrl('/play'));
	}

	if ('seen' === opened.kind) {
		await runInInjectionContext(injector, settledSessionStatus);
	}

	return opened;
};

export function injectResolvedGame(): OpenedGame {
	return inject(ActivatedRoute).snapshot.data[GAME_DATA] as OpenedGame;
}
