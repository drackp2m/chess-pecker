import type {
	AuthUser,
	Avatar as AvatarResponse,
	ProfileVisibility,
	PublicUser,
	UserAvatar,
	UserSummary,
} from '@chesspecker/api-definitions';

import { optionalField } from '../../../shared/util/optional-field';
import { Avatar, User } from '../user.entity';

export function toAvatarResponse(avatar: Avatar): AvatarResponse {
	return { piece: avatar.piece, color: avatar.color, background: avatar.background };
}

export function presentUserSummary(user: User): UserSummary {
	return { uuid: user.uuid, username: user.username };
}

export function presentUserAvatar(user: User): UserAvatar {
	const avatar = user.avatar;

	return {
		uuid: user.uuid,
		avatar: null === avatar || undefined === avatar ? null : toAvatarResponse(avatar),
	};
}

export function presentAuthUser(user: User): AuthUser {
	return {
		...presentPublicUser(user),
		role: user.role,
		...optionalField('email', user.email),
		...presentProfileVisibility(user),
	};
}

export function presentProfileVisibility(user: User): ProfileVisibility {
	return { gameVisibility: user.gameVisibility, positionVisibility: user.positionVisibility };
}

export function presentPublicUser(user: User): PublicUser {
	return { ...presentUserSummary(user), avatar: presentUserAvatar(user).avatar };
}
