import type {
	ProfileVisibility,
	UpdateProfileVisibilityRequest,
} from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { User } from '../user.entity';
import { UserRepository } from '../user.repository';
import { presentProfileVisibility } from '../util/user-summary.util';

@Injectable()
export class UpdateProfileVisibilityUseCase {
	constructor(
		@Inject(UserRepository)
		private readonly userRepository: UserRepository,
	) {}

	async execute(user: User, request: UpdateProfileVisibilityRequest): Promise<ProfileVisibility> {
		return presentProfileVisibility(await this.userRepository.updateVisibility(user.uuid, request));
	}
}
