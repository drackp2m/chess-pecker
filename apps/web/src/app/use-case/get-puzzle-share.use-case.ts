import { Injectable, inject } from '@angular/core';
import type { PuzzleShare } from '@chesspecker/api-definitions';

import { ApiSdkService } from '@app/service/api-sdk.service';

@Injectable({
	providedIn: 'root',
})
export class GetPuzzleShareUseCase {
	private readonly apiSdk = inject(ApiSdkService);

	async execute(uuid: string): Promise<PuzzleShare> {
		return this.apiSdk.GET.puzzleShare('/:uuid', { path: { uuid } });
	}
}
