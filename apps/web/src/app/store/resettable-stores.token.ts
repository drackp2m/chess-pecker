import { InjectionToken, inject } from '@angular/core';

import { Entity } from '@app/definition/entity-policy.constant';
import { Resettable } from '@app/definition/resettable.interface';
import { ActivityStore } from '@app/store/activity.store';
import { AvatarStore } from '@app/store/avatar.store';
import { BookmarkStore } from '@app/store/bookmark.store';
import { FriendStore } from '@app/store/friend.store';
import { GameImportStore } from '@app/store/game-import.store';
import { GameInvitationStore } from '@app/store/game-invitation.store';
import { LiveGameStore } from '@app/store/live-game.store';
import { NotificationStore } from '@app/store/notification.store';
import { ProfileStore } from '@app/store/profile.store';
import { ReceivedShareStore } from '@app/store/received-share.store';
import { SettingStore } from '@app/store/setting.store';
import { ShareStore } from '@app/store/share.store';
import { SyncStore } from '@app/store/sync.store';
import { TrainingStore } from '@app/store/training.store';
import { UnansweredPlayStore } from '@app/store/unanswered-play.store';
import { UserDirectoryStore } from '@app/store/user-directory.store';

export type ResettableStores = Readonly<Record<Entity, readonly Resettable[]>>;

export const RESETTABLE_STORES = new InjectionToken<ResettableStores>('RESETTABLE_STORES', {
	providedIn: 'root',
	factory: () => ({
		training: [inject(SyncStore), inject(TrainingStore)],
		bookmark: [inject(BookmarkStore)],
		accountSetting: [inject(SettingStore)],
		owner: [],
		lastSeenVersion: [],
		intro: [],
		game: [inject(GameImportStore)],
		position: [],
		library: [],
		sentShare: [inject(ShareStore)],
		receivedShare: [inject(ReceivedShareStore)],
		friendship: [inject(ProfileStore), inject(FriendStore)],
		gameInvitation: [inject(GameInvitationStore)],
		friendGame: [inject(UnansweredPlayStore)],
		liveGame: [inject(LiveGameStore)],
		notification: [inject(NotificationStore)],
		avatar: [inject(AvatarStore), inject(UserDirectoryStore)],
		activity: [inject(ActivityStore)],
		catalog: [],
	}),
});
