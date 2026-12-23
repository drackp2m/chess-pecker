import { Injectable, computed, effect, inject, untracked } from '@angular/core';
import type { GameDetail, UserSummary } from '@chesspecker/api-definitions';
import type { PieceColor } from '@chesspecker/chess';

import type { TranslationRef } from '@app/definition/i18n.type';
import { GameResult } from '@app/definition/match.type';
import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { injectResolvedGame } from '@app/page/play/service/game.resolver';
import { LiveSeat, liveHeadline, oppositeOf, seatOf } from '@app/page/play/store/live-match';
import { outcomeOf, snapshotOfDetail } from '@app/page/play/store/match-game';
import { MatchStore } from '@app/page/play/store/match.store';
import { SessionStore } from '@app/store/session.store';

export interface LivePlayer {
	readonly user: UserSummary;
	readonly leftMs: number | undefined;
	readonly isRunning: boolean;
}

export function injectLiveSeat(): LiveSeat | undefined {
	return seatOf(injectResolvedGame(), inject(SessionStore).user()?.uuid);
}

export function injectLiveMatch(): LiveMatchService | undefined {
	return undefined === injectLiveSeat() ? undefined : inject(LiveMatchService);
}

@Injectable()
export class LiveMatchService {
	private readonly store = inject(MatchStore);
	private readonly opponent = inject(FriendOpponent);
	private readonly seat = requireSeat();

	readonly result = computed<GameResult | null>(
		() => this.opponent.game()?.result ?? outcomeOf(this.store.snapshot(), 'engine').result,
	);

	readonly headline = computed<TranslationRef>(() =>
		liveHeadline(this.seat, {
			status: this.store.status(),
			result: this.result(),
			isMyTurn: this.store.livePosition().turn === this.seat.color,
			isConnected: this.opponent.isConnected(),
		}),
	);

	readonly top = computed(() => this.playerOf(oppositeOf(this.store.orientation())));

	readonly bottom = computed(() => this.playerOf(this.store.orientation()));

	constructor() {
		effect(() => {
			const game = this.opponent.settled();

			if (undefined !== game) {
				untracked(() => {
					this.store.follow(snapshotOfDetail(game, this.seat.color));
				});
			}
		});
	}

	open(): void {
		const { game, color } = this.seat;

		this.store.restore(snapshotOfDetail(game, color));
		this.opponent.watch(game.uuid);
	}

	detail(): GameDetail {
		const { game } = this.seat;
		const { status, result, termination } = this.opponent.game() ?? game;

		return { ...game, record: this.store.record(), status, result, termination };
	}

	private playerOf(color: PieceColor): LivePlayer {
		const { me, rival } = this.seat;
		const clock = this.opponent.clock();

		return {
			user: color === this.seat.color ? me : rival,
			leftMs: clock?.[color],
			isRunning: 'playing' === this.store.status() && color === clock?.turn,
		};
	}
}

function requireSeat(): LiveSeat {
	const seat = injectLiveSeat();

	if (undefined === seat) {
		throw new Error('This game is not being played by whoever opened it');
	}

	return seat;
}
