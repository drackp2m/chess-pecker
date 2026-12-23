import { Injectable, inject } from '@angular/core';
import type { Visibility } from '@chesspecker/api-definitions';

import { GameRepository } from '@app/repository/game.repository';
import { ApiSdkService } from '@app/service/api-sdk.service';

export type OwnGameVisibility =
	| { readonly kind: 'ready'; readonly visibility: Visibility | null }
	| { readonly kind: 'unavailable' }
	| { readonly kind: 'waiting' };

const WAITING: OwnGameVisibility = { kind: 'waiting' };

const UNAVAILABLE: OwnGameVisibility = { kind: 'unavailable' };

@Injectable({
	providedIn: 'root',
})
export class GetGameVisibilityUseCase {
	private readonly repository = inject(GameRepository);
	private readonly apiSdk = inject(ApiSdkService);

	async execute(uuid: string): Promise<OwnGameVisibility> {
		const row = await this.repository.findByRef(uuid).catch(() => undefined);

		if (undefined !== row && undefined === row.syncedAt) {
			return undefined === row.rejectedAt ? WAITING : UNAVAILABLE;
		}

		try {
			const { visibility } = await this.apiSdk.GET.game('/:uuid', {
				path: { uuid: row?.uuid ?? uuid },
				query: {},
			});

			return undefined === visibility ? UNAVAILABLE : { kind: 'ready', visibility };
		} catch {
			return UNAVAILABLE;
		}
	}
}
