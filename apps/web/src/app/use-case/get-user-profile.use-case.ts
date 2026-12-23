import { Injectable, inject } from '@angular/core';
import type { PublicUser } from '@chesspecker/api-definitions';

import { ApiSdkService } from '@app/service/api-sdk.service';
import { UserDirectoryStore } from '@app/store/user-directory.store';

@Injectable({
	providedIn: 'root',
})
export class GetUserProfileUseCase {
	private readonly apiSdk = inject(ApiSdkService);
	private readonly directory = inject(UserDirectoryStore);

	async execute(username: string): Promise<PublicUser> {
		const user = await this.apiSdk.GET.user('/profile/:username', { path: { username } });

		this.directory.remember([user]);

		return user;
	}
}
