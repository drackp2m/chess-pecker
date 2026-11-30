import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { PendingSyncModalComponent } from '@app/component/pending-sync-modal/pending-sync-modal.component';
import { SyncPolicy } from '@app/definition/sync-policy.constant';
import { ModalStore } from '@app/store/modal.store';
import { SessionStore } from '@app/store/session.store';
import { SyncStore } from '@app/store/sync.store';
import { DiscardLocalDataUseCase } from '@app/use-case/discard-local-data.use-case';
import { HasUnsavedWorkUseCase } from '@app/use-case/has-unsaved-work.use-case';
import { Async } from '@app/util/async';

/**
 * Logging out, whole and in one place: ask whether anything exists only here, close against
 * the API, and leave the device as if nobody had signed in.
 */
@Injectable({
	providedIn: 'root',
})
export class LogoutUseCase {
	private readonly hasUnsavedWorkUseCase = inject(HasUnsavedWorkUseCase);
	private readonly modalStore = inject(ModalStore);
	private readonly sessionStore = inject(SessionStore);

	private readonly syncStore = inject(SyncStore);
	private readonly discardLocalDataUseCase = inject(DiscardLocalDataUseCase);

	/** `false` when it never closed: the user cancelled, or the API could not. */
	async execute(): Promise<boolean> {
		if (!(await this.confirmPending())) {
			return false;
		}

		if (!(await this.sessionStore.logout())) {
			return false;
		}

		await this.forgetEverything();

		return true;
	}

	/**
	 * What never reached the server exists only here and logging out deletes it, so it is
	 * pushed first: the modal only appears if that push could not manage everything.
	 */
	private async confirmPending(): Promise<boolean> {
		await Async.within(this.syncStore.flush(), SyncPolicy.flushTimeoutMs);

		if (!(await this.hasUnsavedWorkUseCase.execute())) {
			return true;
		}

		const modal = await this.modalStore.open(PendingSyncModalComponent);

		return firstValueFrom(modal.instance.onClose$);
	}

	/** The session is already closed, so a failed wipe cannot bring the logout down. */
	private async forgetEverything(): Promise<void> {
		try {
			await this.discardLocalDataUseCase.execute();
		} catch (error) {
			console.error('Could not clear the local data on log out', error);
		}
	}
}
