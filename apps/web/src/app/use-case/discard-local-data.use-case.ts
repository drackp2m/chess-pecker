import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import {
	DiscardAction,
	DiscardLocalDataModalComponent,
} from '@app/component/discard-local-data-modal/discard-local-data-modal.component';
import { ENTITIES, Entity, isClearedOnLogout } from '@app/definition/entity-policy.constant';
import { LocalOwner } from '@app/definition/model/setting/local-owner.type';
import { Resettable } from '@app/definition/resettable.interface';
import { LocalDataRepository } from '@app/repository/local-data.repository';
import { ActivityStore } from '@app/store/activity.store';
import { AvatarStore } from '@app/store/avatar.store';
import { BookmarkStore } from '@app/store/bookmark.store';
import { FriendStore } from '@app/store/friend.store';
import { ModalStore } from '@app/store/modal.store';
import { NotificationStore } from '@app/store/notification.store';
import { ProfileStore } from '@app/store/profile.store';
import { ReceivedShareStore } from '@app/store/received-share.store';
import { ShareStore } from '@app/store/share.store';
import { SyncStore } from '@app/store/sync.store';
import { TrainingStore } from '@app/store/training.store';
import { UserDirectoryStore } from '@app/store/user-directory.store';
import { LocalWorkUseCase } from '@app/use-case/local-work.use-case';
import { SYNC_LOCK, withExclusiveLock } from '@app/util/exclusive-lock';

export interface DiscardContext {
	readonly action: DiscardAction;
	readonly owner: LocalOwner | undefined;
}

@Injectable({
	providedIn: 'root',
})
export class DiscardLocalDataUseCase {
	private readonly localDataRepository = inject(LocalDataRepository);
	private readonly localWorkUseCase = inject(LocalWorkUseCase);
	private readonly modalStore = inject(ModalStore);

	readonly resettable: Readonly<Record<Entity, readonly Resettable[]>> = {
		training: [inject(SyncStore), inject(TrainingStore)],
		bookmark: [inject(BookmarkStore)],
		accountSetting: [],
		owner: [],
		lastSeenVersion: [],
		intro: [],
		match: [],
		library: [],
		sentShare: [inject(ShareStore)],
		receivedShare: [inject(ReceivedShareStore)],
		friendship: [inject(ProfileStore), inject(FriendStore)],
		notification: [inject(NotificationStore)],
		avatar: [inject(AvatarStore), inject(UserDirectoryStore)],
		activity: [inject(ActivityStore)],
		catalog: [],
	};

	async confirm(context: DiscardContext): Promise<boolean> {
		if (!(await this.localWorkUseCase.hasUnsaved())) {
			return true;
		}

		const modal = await this.modalStore.open(DiscardLocalDataModalComponent);

		modal.setInput('action', context.action);
		modal.setInput('owner', context.owner?.username ?? null);

		return firstValueFrom(modal.instance.onClose$);
	}

	async execute(): Promise<void> {
		await withExclusiveLock(SYNC_LOCK, () => this.localDataRepository.clearUserData());

		for (const entity of ENTITIES.filter(isClearedOnLogout)) {
			for (const store of this.resettable[entity]) {
				store.reset();
			}
		}
	}
}
