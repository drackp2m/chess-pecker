import type { PublicUser } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { UserRepository } from '../user.repository';
import { presentPublicUser } from '../util/user-summary.util';

@Injectable()
export class GetUserProfileUseCase {
	constructor(
		@Inject(UserRepository)
		private readonly userRepository: UserRepository,
	) {}

	async execute(username: string): Promise<PublicUser> {
		return presentPublicUser(await this.userRepository.getOne({ username }));
	}
}
