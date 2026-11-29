import { Injectable, inject } from '@angular/core';
import type {
	GetTrainingAttemptsRequest,
	Training,
	TrainingAttemptHistory,
} from '@chesspecker/api-definitions';

import { ApiSdkService } from '@app/service/api-sdk.service';

@Injectable({
	providedIn: 'root',
})
export class TrainingRepository {
	private readonly apiSdk = inject(ApiSdkService);

	async list(): Promise<readonly Training[]> {
		return this.apiSdk.GET.training('', { cancellable: false });
	}

	/** One page of the history. Without `since` it starts from the beginning. */
	async listAttempts(
		uuid: string,
		query: GetTrainingAttemptsRequest,
	): Promise<TrainingAttemptHistory> {
		return this.apiSdk.GET.training('/:uuid/attempt', {
			path: { uuid },
			query,
			cancellable: false,
		});
	}
}
