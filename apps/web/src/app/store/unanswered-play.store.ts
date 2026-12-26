import { Injectable, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { patchState, signalStore, withState } from '@ngrx/signals';

import { Resettable } from '@app/definition/resettable.interface';
import {
	FriendGameRow,
	OngoingFriendGameRow,
	UnansweredMove,
	UnansweredPlay,
} from '@app/repository/definition/friend-game-schema.interface';
import { FriendGameRepository } from '@app/repository/friend-game.repository';
import { ApiSocketService } from '@app/service/api-socket.service';
import { KeepUnansweredPlayUseCase } from '@app/use-case/keep-unanswered-play.use-case';
import { SendUnansweredPlayUseCase } from '@app/use-case/send-unanswered-play.use-case';
import { GameUrl } from '@app/util/game-url';

interface UnansweredPlayStoreProps {
	moves: ReadonlyMap<string, UnansweredMove>;
}

const initialState: UnansweredPlayStoreProps = { moves: new Map() };

@Injectable({
	providedIn: 'root',
})
export class UnansweredPlayStore
	extends signalStore({ protectedState: false }, withState(initialState))
	implements Resettable
{
	private readonly apiSocket = inject(ApiSocketService);
	private readonly repository = inject(FriendGameRepository);
	private readonly router = inject(Router);
	private readonly keepUnansweredPlayUseCase = inject(KeepUnansweredPlayUseCase);
	private readonly sendUnansweredPlayUseCase = inject(SendUnansweredPlayUseCase);

	private sending = Promise.resolve();

	constructor() {
		super();

		this.load();

		effect(() => {
			if (this.apiSocket.isConnected()) {
				void untracked(() => this.send());
			}
		});
	}

	async keep(uuid: string, change: Partial<UnansweredPlay>): Promise<void> {
		const { move } = change;

		if (undefined !== move) {
			this.mark(uuid, move);
		}

		try {
			await this.keepUnansweredPlayUseCase.execute(uuid, change);
		} catch (error: unknown) {
			console.error('Could not keep on the device what the server has not answered', error);
		}
	}

	async send(): Promise<void> {
		this.sending = this.sending.then(() => this.sendAll());

		return this.sending;
	}

	reset(): void {
		patchState(this, initialState);
	}

	private load(): void {
		void this.list().then((rows) => {
			for (const { uuid, unanswered } of rows) {
				this.mark(uuid, unanswered?.move ?? null);
			}
		});
	}

	private async sendAll(): Promise<void> {
		for (const row of await this.list()) {
			if (!this.apiSocket.isConnected()) {
				return;
			}

			if (!this.isOpen(row.uuid)) {
				await this.sendOne(row);
			}
		}
	}

	private async sendOne(row: OngoingFriendGameRow): Promise<void> {
		const left = await this.sendUnansweredPlayUseCase.execute(row);

		if (!this.isOpen(row.uuid)) {
			await this.keep(row.uuid, left);
		}
	}

	private async list(): Promise<readonly OngoingFriendGameRow[]> {
		const rows = await this.repository.list('friendGame').catch((): FriendGameRow[] => []);

		return rows
			.filter((row) => 'playing' === row.status)
			.filter(({ unanswered }) => undefined !== unanswered);
	}

	private isOpen(uuid: string): boolean {
		return GameUrl.isOpen(this.router.url, uuid);
	}

	private mark(uuid: string, move: UnansweredMove | null): void {
		const moves = new Map(this.moves());

		if (null === move) {
			moves.delete(uuid);
		} else {
			moves.set(uuid, move);
		}

		patchState(this, { moves });
	}
}
