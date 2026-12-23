import type { UpdateProfileVisibilityRequest } from '@chesspecker/api-definitions';

import { NotFoundException } from '../../shared/exception/not-found.exception';
import { CustomRepository } from '../../shared/util/custom-entity.repository';

import { Avatar, User } from './user.entity';

export class UserRepository extends CustomRepository<User> {
	findActiveUsers(): User[] {
		return [];
	}

	async updateAvatar(uuid: string, avatar: Avatar): Promise<void> {
		const entityManager = this.entityManager.fork();
		const user = await entityManager.findOne(User, { uuid });

		if (null === user) {
			throw new NotFoundException('not exists', 'user');
		}

		user.avatar = avatar;
		await entityManager.flush();
	}

	async updateVisibility(uuid: string, changes: UpdateProfileVisibilityRequest): Promise<User> {
		const entityManager = this.entityManager.fork();
		const user = await entityManager.findOne(User, { uuid });

		if (null === user) {
			throw new NotFoundException('not exists', 'user');
		}

		user.gameVisibility = changes.gameVisibility ?? user.gameVisibility;
		user.positionVisibility = changes.positionVisibility ?? user.positionVisibility;
		await entityManager.flush();

		return user;
	}
}
