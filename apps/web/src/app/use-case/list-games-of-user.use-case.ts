import { Injectable, inject } from '@angular/core';
import type { GameDetail, ListPage } from '@chesspecker/api-definitions';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { PageFeed } from '@app/util/page-feed';

@Injectable({
	providedIn: 'root',
})
export class ListGamesOfUserUseCase {
	private readonly apiSdk = inject(ApiSdkService);

	async execute(username: string, last?: GameDetail): Promise<ListPage<GameDetail>> {
		return this.apiSdk.GET.game('', { query: { username, ...PageFeed.cursorAfter(last) } });
	}
}
