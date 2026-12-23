import { inject } from '@angular/core';
import { ActivatedRoute, RedirectCommand, ResolveFn, Router } from '@angular/router';

import { OpenPositionUseCase, OpenedPosition } from '@app/use-case/open-position.use-case';

export const POSITION_DATA = 'position';

export const resolvePosition: ResolveFn<OpenedPosition | RedirectCommand> = async (route) => {
	const openPositionUseCase = inject(OpenPositionUseCase);
	const router = inject(Router);
	const uuid = route.paramMap.get('uuid') ?? '';
	const via = route.queryParamMap.get('via') ?? undefined;

	return (
		(await openPositionUseCase.execute(uuid, via)) ??
		new RedirectCommand(router.parseUrl('/play/positions'))
	);
};

export function injectResolvedPosition(): OpenedPosition {
	return inject(ActivatedRoute).snapshot.data[POSITION_DATA] as OpenedPosition;
}
