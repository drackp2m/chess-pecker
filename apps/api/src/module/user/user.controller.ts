import {
	avatarSchema,
	getUserAvatarsRequestSchema,
	searchUserRequestSchema,
	updateProfileVisibilityRequestSchema,
} from '@chesspecker/api-definitions';
import type {
	Avatar,
	GetUserAvatarsRequestParsed,
	ProfileVisibility,
	PublicUser,
	SearchUserRequest,
	UpdateAvatarRequest,
	UpdateProfileVisibilityRequest,
	UserAvatar,
} from '@chesspecker/api-definitions';
import { Body, Controller, Get, Inject, Param, Patch, Query } from '@nestjs/common';

import { CurrentUser } from '../auth/decorator/current-user.decorator';

import { GetUserAvatarsUseCase } from './use-case/get-user-avatars.use-case';
import { GetUserProfileUseCase } from './use-case/get-user-profile.use-case';
import { SearchUsersUseCase } from './use-case/search-users.use-case';
import { UpdateAvatarUseCase } from './use-case/update-avatar.use-case';
import { UpdateProfileVisibilityUseCase } from './use-case/update-profile-visibility.use-case';
import { User } from './user.entity';

@Controller('user')
export class UserController {
	constructor(
		@Inject(SearchUsersUseCase)
		private readonly searchUsersUseCase: SearchUsersUseCase,
		@Inject(UpdateAvatarUseCase)
		private readonly updateAvatarUseCase: UpdateAvatarUseCase,
		@Inject(GetUserAvatarsUseCase)
		private readonly getUserAvatarsUseCase: GetUserAvatarsUseCase,
		@Inject(GetUserProfileUseCase)
		private readonly getUserProfileUseCase: GetUserProfileUseCase,
		@Inject(UpdateProfileVisibilityUseCase)
		private readonly updateProfileVisibilityUseCase: UpdateProfileVisibilityUseCase,
	) {}

	@Get()
	async search(
		@CurrentUser() user: User,
		@Query({ schema: searchUserRequestSchema }) search: SearchUserRequest,
	): Promise<PublicUser[]> {
		return this.searchUsersUseCase.execute(user, search);
	}

	@Get('avatar')
	async getAvatars(
		@Query({ schema: getUserAvatarsRequestSchema }) request: GetUserAvatarsRequestParsed,
	): Promise<UserAvatar[]> {
		return this.getUserAvatarsUseCase.execute(request);
	}

	@Get('profile/:username')
	async getProfile(@Param('username') username: string): Promise<PublicUser> {
		return this.getUserProfileUseCase.execute(username);
	}

	@Patch('avatar')
	async updateAvatar(
		@CurrentUser() user: User,
		@Body({ schema: avatarSchema }) request: UpdateAvatarRequest,
	): Promise<Avatar> {
		return this.updateAvatarUseCase.execute(user, request);
	}

	@Patch('visibility')
	async updateVisibility(
		@CurrentUser() user: User,
		@Body({ schema: updateProfileVisibilityRequestSchema })
		request: UpdateProfileVisibilityRequest,
	): Promise<ProfileVisibility> {
		return this.updateProfileVisibilityUseCase.execute(user, request);
	}
}
