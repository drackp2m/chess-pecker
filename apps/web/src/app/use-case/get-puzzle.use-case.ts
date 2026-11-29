import { Injectable, inject } from '@angular/core';

import { Puzzle } from '@app/definition/puzzle.type';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { PuzzleMapper } from '@app/util/puzzle-mapper';

@Injectable({
	providedIn: 'root',
})
export class GetPuzzleUseCase {
	private readonly apiSdk = inject(ApiSdkService);

	async execute(lichessId: string): Promise<Puzzle> {
		const puzzle = await this.apiSdk.GET.puzzle('/:lichessId', { path: { lichessId } });

		return PuzzleMapper.toPuzzle(puzzle);
	}
}
