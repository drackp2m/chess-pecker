import { Injectable, inject } from '@angular/core';
import type { PuzzleShare, PuzzleShareResultRequest } from '@chesspecker/api-definitions';

import { ApiSdkService } from '@app/service/api-sdk.service';

/** It counts once, so a second answer to the same challenge comes back refused. */
@Injectable({
	providedIn: 'root',
})
export class SubmitPuzzleShareAttemptUseCase {
	private readonly apiSdk = inject(ApiSdkService);

	async execute(uuid: string, result: PuzzleShareResultRequest): Promise<PuzzleShare> {
		return this.apiSdk.POST.puzzleShare('/:uuid/attempt', { path: { uuid }, params: result });
	}
}
