import { Injectable, inject } from '@angular/core';
import type {
	ProfileVisibility,
	UpdateProfileVisibilityRequest,
} from '@chesspecker/api-definitions';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { SessionStore } from '@app/store/session.store';

@Injectable({
	providedIn: 'root',
})
export class UpdateProfileVisibilityUseCase {
	private readonly apiSdk = inject(ApiSdkService);
	private readonly session = inject(SessionStore);

	async execute(changes: UpdateProfileVisibilityRequest): Promise<ProfileVisibility> {
		const visibility = await this.apiSdk.PATCH.user('/visibility', { params: changes });

		this.session.adoptVisibility(visibility);

		return visibility;
	}
}
