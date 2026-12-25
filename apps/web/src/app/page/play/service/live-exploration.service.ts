import { Injectable, Injector, effect, inject, untracked } from '@angular/core';
import { ChessExploration } from '@chesspecker/chess';

import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { MatchStore } from '@app/page/play/store/match.store';
import { ApiSocketService } from '@app/service/api-socket.service';

interface SentExploration {
	readonly index: number;
	readonly exploration: ChessExploration;
}

interface UnsentExploration extends SentExploration {
	readonly position: number;
}

@Injectable()
export class LiveExplorationService {
	private readonly store = inject(MatchStore);
	private readonly opponent = inject(FriendOpponent);
	private readonly apiSocket = inject(ApiSocketService);
	private readonly injector = inject(Injector);

	private readonly sent = new Map<number, SentExploration>();

	private savedCount = 0;
	private isSending = false;

	watch(uuid: string): void {
		effect(
			() => {
				const isWaiting = 0 < this.store.explorations().length;

				if (this.canSend() && isWaiting) {
					void untracked(() => this.send(uuid)).catch(() => undefined);
				}
			},
			{ injector: this.injector },
		);
	}

	private canSend(): boolean {
		return 'playing' === this.opponent.settled()?.status && this.opponent.isConnected();
	}

	private async send(uuid: string): Promise<void> {
		if (this.isSending) {
			return;
		}

		this.isSending = true;

		try {
			let next = this.next();

			while (undefined !== next && (await this.save(uuid, next))) {
				next = this.next();
			}
		} finally {
			this.isSending = false;
		}
	}

	private next(): UnsentExploration | undefined {
		const explorations = this.store.explorations();
		const position = explorations.findIndex(
			(exploration, index) => exploration !== this.sent.get(index)?.exploration,
		);
		const exploration = explorations[position];

		if (undefined === exploration || !this.canSend()) {
			return undefined;
		}

		return { position, index: this.sent.get(position)?.index ?? this.freeIndex(), exploration };
	}

	private freeIndex(): number {
		return Math.max(this.savedCount, this.opponent.game()?.explorations.length ?? 0);
	}

	private async save(
		uuid: string,
		{ position, index, exploration }: UnsentExploration,
	): Promise<boolean> {
		const { at, events } = exploration;
		const reply = await this.apiSocket.request('live-game:explore', {
			uuid,
			index,
			exploration: { at, events: [...events] },
		});

		this.savedCount = reply.game?.explorations.length ?? this.savedCount;

		if ('refused' === reply.kind && 'stale' === reply.reason) {
			this.sent.delete(position);

			return undefined !== reply.game;
		}

		if ('refused' === reply.kind && 'invalid' !== reply.reason) {
			return false;
		}

		this.sent.set(position, { index, exploration });

		return true;
	}
}
