import { Injectable, inject } from '@angular/core';

import { CountUnsavedWorkUseCase } from '@app/use-case/count-unsaved-work.use-case';

@Injectable({
	providedIn: 'root',
})
export class HasUnsavedWorkUseCase {
	private readonly countUnsavedWorkUseCase = inject(CountUnsavedWorkUseCase);

	async execute(): Promise<boolean> {
		try {
			const counts = await this.countUnsavedWorkUseCase.execute();

			return Object.values(counts).some((count) => 0 < count);
		} catch (error) {
			console.error('Could not count what this device would lose', error);

			return true;
		}
	}
}
