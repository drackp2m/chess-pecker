import { Injectable, inject } from '@angular/core';
import type { ListPage, PositionDetail } from '@chesspecker/api-definitions';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { PageFeed } from '@app/util/page-feed';

@Injectable({
	providedIn: 'root',
})
export class ListPositionsOfUserUseCase {
	private readonly apiSdk = inject(ApiSdkService);

	async execute(username: string, last?: PositionDetail): Promise<ListPage<PositionDetail>> {
		return this.apiSdk.GET.position('', { query: { username, ...PageFeed.cursorAfter(last) } });
	}
}
