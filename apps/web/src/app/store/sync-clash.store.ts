import { Injectable } from '@angular/core';
import { patchState, signalStore, withState } from '@ngrx/signals';

import { SyncDiscard, SyncDiscardNotice } from '@app/definition/sync-discard.type';

interface SyncClashStoreProps {
	onScreen: string | null;
	last: SyncDiscardNotice | null;
}

const initialState: SyncClashStoreProps = {
	onScreen: null,
	last: null,
};

@Injectable({
	providedIn: 'root',
})
export class SyncClashStore extends signalStore(
	{ protectedState: false },
	withState(initialState),
) {
	show(attemptUuid: string | null): void {
		patchState(this, { onScreen: attemptUuid });
	}

	report(discard: SyncDiscard): void {
		const onScreen = this.onScreen();
		const clash = 'trainingUuid' in discard ? discard.clash : undefined;
		const isOnScreen =
			null !== onScreen && 'attempt' === clash?.entity && onScreen === clash.clientRef;

		patchState(this, {
			last: { ...discard, id: (this.last()?.id ?? 0) + 1, isOnScreen },
		});
	}
}
