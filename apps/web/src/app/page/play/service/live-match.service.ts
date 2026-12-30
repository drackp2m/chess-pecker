import { Injectable, computed, effect, inject, untracked } from '@angular/core';
import { canOfferDraw } from '@chesspecker/api-definitions';
import type { GameDetail, PresenceState } from '@chesspecker/api-definitions';
import { ChessRecord } from '@chesspecker/chess';
import type { PieceColor } from '@chesspecker/chess';

import type { TranslationRef } from '@app/definition/i18n.type';
import { GameResult } from '@app/definition/match.type';
import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { injectResolvedGame } from '@app/page/play/service/game.resolver';
import { LiveSeat, liveHeadline, oppositeOf, seatOf } from '@app/page/play/store/live-match';
import { UndoStanding, undoStanding } from '@app/page/play/store/live-undo';
import { outcomeOf, snapshotOfDetail } from '@app/page/play/store/match-game';
import { MatchStore } from '@app/page/play/store/match.store';
import {
	PlayerTime,
	SeatedPlayer,
	StillGame,
	stillGameOf,
	stillTime,
} from '@app/page/play/store/seated-player';
import { UnansweredPlay } from '@app/repository/definition/friend-game-schema.interface';
import { SessionStore } from '@app/store/session.store';
import { OpenedGame } from '@app/use-case/open-game.use-case';
import { ClockText } from '@app/util/clock-text';

export type LiveDraw = 'received' | 'sent' | 'declined';

export function injectLiveSeat(): LiveSeat | undefined {
	return seatOf(injectResolvedGame(), inject(SessionStore).user()?.uuid);
}

export function requireLiveSeat(): LiveSeat {
	const seat = injectLiveSeat();

	if (undefined === seat) {
		throw new Error('This game is not being played by whoever opened it');
	}

	return seat;
}

export function injectLiveMatch(): LiveMatchService | undefined {
	return undefined === injectLiveSeat() ? undefined : inject(LiveMatchService);
}

function savedAtOf(opened: OpenedGame): Date | undefined {
	return 'seen' === opened.kind ? opened.savedAt : undefined;
}

export function unansweredOf(opened: OpenedGame): UnansweredPlay {
	const nothing: UnansweredPlay = { move: null, explorations: [] };

	return 'seen' === opened.kind ? (opened.unanswered ?? nothing) : nothing;
}

@Injectable()
export class LiveMatchService {
	private readonly store = inject(MatchStore);
	private readonly opponent = inject(FriendOpponent);
	private readonly seat = requireLiveSeat();
	private readonly opened = injectResolvedGame();
	private readonly savedAt = savedAtOf(this.opened);
	private readonly copy = stillGameOf(this.opened);
	private readonly rivalColor = oppositeOf(this.seat.color);

	private readonly plies = computed(() => ChessRecord.plies(this.store.record()));

	readonly isOngoing = computed(
		() =>
			this.opponent.isConnected() &&
			'playing' === this.store.status() &&
			'playing' === this.opponent.game()?.status,
	);

	private readonly claimInMs = computed(() => {
		const claimAtMs = this.opponent.game()?.presence[this.rivalColor].claimAtMs ?? null;

		return this.isOngoing() && null !== claimAtMs
			? claimAtMs - this.opponent.elapsedMs()
			: undefined;
	});

	private readonly stillGame = computed<StillGame | undefined>(() => {
		const game = this.opponent.game();

		return undefined === game || 'over' === game.status ? (game ?? this.copy) : undefined;
	});

	readonly copyDate = computed(() =>
		this.opponent.isConnected() || this.opponent.canPlay() ? undefined : this.savedAt,
	);

	readonly isMoveUnanswered = this.opponent.isMoveUnanswered;

	readonly rivalName = this.seat.rival.username;

	readonly draw = computed<LiveDraw | undefined>(() => {
		const offer = this.opponent.game()?.drawOffer ?? null;

		if (!this.isOngoing() || null === offer) {
			return undefined;
		}

		const isMine = this.seat.color === offer.by;

		if ('pending' === offer.status) {
			return isMine ? 'sent' : 'received';
		}

		return isMine && this.plies() <= offer.at + 1 ? 'declined' : undefined;
	});

	readonly canOfferDraw = computed(
		() =>
			this.isOngoing() &&
			'received' !== this.draw() &&
			canOfferDraw(this.opponent.game()?.drawOffer ?? null, this.seat.color, this.plies()),
	);

	readonly canClaim = computed(() => 0 >= (this.claimInMs() ?? Infinity));

	readonly isAsking = computed(() => 'received' === this.draw() || this.canClaim());

	readonly claimWait = computed(() => {
		const left = this.claimInMs();

		return undefined === left || 0 >= left ? undefined : ClockText.countdown(left);
	});

	readonly result = computed<GameResult | null>(
		() => this.opponent.game()?.result ?? outcomeOf(this.store.snapshot(), 'engine').result,
	);

	readonly undoStanding = computed<UndoStanding | undefined>(() => {
		const game = this.opponent.game();

		return undefined === game ? undefined : undoStanding(game, this.seat.color);
	});

	readonly headline = computed<TranslationRef>(() =>
		liveHeadline(this.seat, {
			status: this.store.status(),
			result: this.result(),
			isMyTurn: this.store.livePosition().turn === this.seat.color,
			isConnected: this.opponent.isConnected(),
			isDrawDeclined: 'declined' === this.draw(),
			undo: this.undoStanding(),
		}),
	);

	readonly top = computed(() => this.playerOf(oppositeOf(this.store.orientation())));

	readonly bottom = computed(() => this.playerOf(this.store.orientation()));

	constructor() {
		effect(() => {
			const game = this.opponent.settled();

			if (undefined !== game) {
				untracked(() => {
					this.store.follow(snapshotOfDetail(game, this.seat.color), game.pendingUndo);
				});
			}
		});
	}

	claim(): void {
		this.opponent.claim();
	}

	offerDraw(): void {
		this.opponent.proposeDraw();
	}

	answerDraw(isAccepted: boolean): void {
		this.opponent.answerDraw(isAccepted);
	}

	open(): void {
		const { game, color } = this.seat;
		const { move, explorations } = unansweredOf(this.opened);

		this.store.restore({
			...snapshotOfDetail(game, color),
			explorations: explorations.map(({ exploration }) => exploration),
		});

		if (move?.known === game.record.length) {
			this.store.playNotation(move.move);
		}

		this.opponent.watch(game.uuid, move);
	}

	detail(): GameDetail {
		const { game } = this.seat;
		const { status, result, termination } = this.opponent.game() ?? game;
		const elapsedMs = (this.opponent.game() ?? this.copy)?.elapsedMs;

		return {
			...game,
			record: this.store.record(),
			...(undefined === elapsedMs ? {} : { elapsedMs }),
			status,
			result,
			termination,
		};
	}

	private rivalPresence(): PresenceState {
		return this.isOngoing()
			? (this.opponent.game()?.presence[this.rivalColor].state ?? 'here')
			: 'here';
	}

	private timeOf(color: PieceColor): PlayerTime {
		const game = this.stillGame();

		return undefined === game
			? { reading: 'live', ms: this.opponent.clock()?.[color] }
			: stillTime(game, color, Math.min(this.store.cursor(), ChessRecord.plies(game.record)));
	}

	private playerOf(color: PieceColor): SeatedPlayer {
		const { me, rival } = this.seat;
		const user = color === this.seat.color ? me : rival;

		return {
			name: user.username,
			user,
			time: this.timeOf(color),
			isRunning: 'playing' === this.store.status() && color === this.opponent.clock()?.turn,
			presence: color === this.rivalColor ? this.rivalPresence() : 'here',
		};
	}
}
