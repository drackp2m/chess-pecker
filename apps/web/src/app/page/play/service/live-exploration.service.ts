import { Injectable, Injector, computed, effect, inject, signal, untracked } from '@angular/core';
import { ChessExploration } from '@chesspecker/chess';

import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { MatchStore } from '@app/page/play/store/match.store';
import { UnansweredExploration } from '@app/repository/definition/friend-game-schema.interface';
import { SendExplorationUseCase } from '@app/use-case/send-exploration.use-case';

interface SentExploration {
	readonly index: number;
	readonly exploration?: ChessExploration;
}

interface NextExploration {
	readonly position: number;
	readonly unsent: UnansweredExploration;
}

@Injectable()
export class LiveExplorationService {
	private readonly store = inject(MatchStore);
	private readonly opponent = inject(FriendOpponent);
	private readonly sendExplorationUseCase = inject(SendExplorationUseCase);
	private readonly injector = inject(Injector);

	private readonly sent = signal<ReadonlyMap<number, SentExploration>>(new Map());

	private savedCount = 0;
	private isSending = false;

	private readonly waiting = computed<readonly NextExploration[]>(() =>
		this.store.explorations().flatMap((exploration, position) => {
			const sent = this.sent().get(position);

			if (exploration === sent?.exploration) {
				return [];
			}

			const place = undefined === sent ? {} : { index: sent.index };

			return [{ position, unsent: { ...place, exploration } }];
		}),
	);

	readonly unanswered = computed(() => this.waiting().map(({ unsent }) => unsent));

	watch(uuid: string, unanswered: readonly UnansweredExploration[] = []): void {
		this.sent.set(
			new Map(
				unanswered.flatMap(({ index }, position) =>
					undefined === index ? [] : [[position, { index }] as const],
				),
			),
		);

		effect(
			() => {
				if (this.canSend() && 0 < this.waiting().length) {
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

	private next(): NextExploration | undefined {
		return this.canSend() ? this.waiting()[0] : undefined;
	}

	private async save(uuid: string, { position, unsent }: NextExploration): Promise<boolean> {
		const known = Math.max(this.savedCount, this.opponent.game()?.explorations.length ?? 0);
		const answer = await this.sendExplorationUseCase.execute(uuid, unsent, known);

		if (undefined === answer) {
			return false;
		}

		const { index, count } = answer;
		const { exploration } = unsent;

		this.savedCount = count;
		this.sent.update((sent) => new Map(sent).set(position, { index, exploration }));

		return true;
	}
}
