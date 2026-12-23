import { Injectable, inject } from '@angular/core';
import type { CountedPage, GameDetail } from '@chesspecker/api-definitions';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { PageFeed } from '@app/util/page-feed';

@Injectable({
	providedIn: 'root',
})
export class ListGameExceptionsUseCase {
	private readonly apiSdk = inject(ApiSdkService);

	async execute(last?: GameDetail): Promise<CountedPage<GameDetail>> {
		return this.apiSdk.GET.game('/exception', { query: PageFeed.cursorAfter(last) });
	}
}
