import { Injectable, inject } from '@angular/core';
import type { CreatePuzzleShareRequest, PuzzleShare } from '@chesspecker/api-definitions';

import { ApiSdkService } from '@app/service/api-sdk.service';

/**
 * One call however many friends it names. The modal only lets one through for now, but
 * nothing here or on the API side is built around that.
 */
@Injectable({
	providedIn: 'root',
})
export class CreatePuzzleShareUseCase {
	private readonly apiSdk = inject(ApiSdkService);

	async execute(request: CreatePuzzleShareRequest): Promise<PuzzleShare> {
		return this.apiSdk.POST.puzzleShare('', { params: request });
	}
}
