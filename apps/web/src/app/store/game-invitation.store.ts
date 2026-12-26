import { Injectable, computed, inject } from '@angular/core';
import type { CreateGameInvitationRequest, GameInvitation } from '@chesspecker/api-definitions';
import { patchState, signalStore, withState } from '@ngrx/signals';

import { Resettable } from '@app/definition/resettable.interface';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { ApiSocketService } from '@app/service/api-socket.service';
import { SessionStore } from '@app/store/session.store';
import { ApiCancelledError } from '@app/util/api-cancelled-error';

interface GameInvitationStoreProps {
	received: readonly GameInvitation[];
	sent: readonly GameInvitation[];
	waiting: GameInvitation | null;
	isSubmitting: boolean;
}

const initialState: GameInvitationStoreProps = {
	received: [],
	sent: [],
	waiting: null,
	isSubmitting: false,
};

@Injectable({
	providedIn: 'root',
})
export class GameInvitationStore
	extends signalStore({ protectedState: false }, withState(initialState))
	implements Resettable
{
	private readonly apiSdk = inject(ApiSdkService);
	private readonly apiSocket = inject(ApiSocketService);
	private readonly session = inject(SessionStore);

	private latestRead = 0;

	readonly isEmpty = computed(() => 0 === this.received().length + this.sent().length);

	constructor() {
		super();

		this.apiSocket.on('game-invitation:changed', () => {
			void this.refresh();
		});
	}

	async refresh(): Promise<void> {
		if (!this.session.isAuthenticated()) {
			return;
		}

		const read = ++this.latestRead;

		try {
			const { received, sent } = await this.apiSdk.GET.gameInvitation('', { cancellable: false });

			if (read === this.latestRead) {
				patchState(this, { received, sent });
			}
		} catch (error: unknown) {
			if (!ApiCancelledError.is(error)) {
				console.error('Could not load the game invitations', error);
			}
		}
	}

	async invite(request: CreateGameInvitationRequest): Promise<void> {
		await this.submit(() => this.apiSdk.POST.gameInvitation('', { params: request }));
	}

	async askRematch(gameUuid: string): Promise<void> {
		await this.submit(() => this.apiSdk.POST.gameInvitation('/rematch', { params: { gameUuid } }));
	}

	async find(uuid: string): Promise<GameInvitation> {
		return this.apiSdk.GET.gameInvitation('/:uuid', { path: { uuid }, cancellable: false });
	}

	async accept(uuid: string): Promise<GameInvitation> {
		return this.submit(async () => {
			const invitation = await this.apiSdk.PATCH.gameInvitation('/:uuid/accept', {
				path: { uuid },
			});

			if (null !== invitation.confirmWithinMs) {
				this.wait(invitation);
			}

			return invitation;
		});
	}

	async confirm(uuid: string): Promise<GameInvitation> {
		return this.submit(() =>
			this.apiSdk.PATCH.gameInvitation('/:uuid/confirm', { path: { uuid } }),
		);
	}

	async postpone(uuid: string): Promise<void> {
		await this.submit(() =>
			this.apiSdk.PATCH.gameInvitation('/:uuid/postpone', { path: { uuid } }),
		);
	}

	stopWaiting(): void {
		patchState(this, { waiting: null });
	}

	async decline(uuid: string): Promise<void> {
		await this.submit(() => this.apiSdk.PATCH.gameInvitation('/:uuid/decline', { path: { uuid } }));
	}

	async cancel(uuid: string): Promise<void> {
		await this.submit(() => this.apiSdk.DELETE.gameInvitation('/:uuid', { path: { uuid } }));
	}

	reset(): void {
		this.latestRead++;
		patchState(this, initialState);
	}

	private wait(waiting: GameInvitation): void {
		patchState(this, ({ received }) => ({
			waiting,
			received: received.map((invitation) =>
				waiting.uuid === invitation.uuid ? waiting : invitation,
			),
		}));
	}

	private async submit<T>(send: () => Promise<T>): Promise<T> {
		patchState(this, { isSubmitting: true });

		try {
			return await send();
		} finally {
			patchState(this, { isSubmitting: false });
			void this.refresh();
		}
	}
}
