import {
	DestroyRef,
	Injectable,
	Injector,
	computed,
	effect,
	inject,
	signal,
	untracked,
} from '@angular/core';
import { gameClockAt, undoRefusal } from '@chesspecker/api-definitions';
import type {
	AnsweredEvent,
	ClientToServerRequest,
	ClockedGame,
	GameClock,
	LiveGame,
	LiveGameReply,
	PlayLiveMoveRequest,
	UndoRefusal,
} from '@chesspecker/api-definitions';
import { ChessMove, ChessNotation, PieceColor } from '@chesspecker/chess';

import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { MatchOpponent } from '@app/page/play/service/match-opponent';
import { clockedGameOf } from '@app/page/play/store/live-undo';
import { UnansweredMove } from '@app/repository/definition/friend-game-schema.interface';
import { ApiSocketService } from '@app/service/api-socket.service';
import { NotificationService } from '@app/service/notification.service';

interface ReceivedGame {
	readonly game: LiveGame;
	readonly at: number;
}

export interface UndoRequest {
	readonly known: number;
	readonly back: number;
	readonly move: ChessMove;
}

interface PendingMove {
	readonly request: PlayLiveMoveRequest;
	readonly at: number;
	readonly playedAt: Date;
}

const TICK_MS = 100;
const UNANSWERED_MS = 3_000;
const DEADLINE_MARGIN_MS = 300;

@Injectable()
export class FriendOpponent implements MatchOpponent {
	readonly kind = 'friend';

	readonly allowsAssistance = false;

	private readonly apiSocket = inject(ApiSocketService);
	private readonly notificationService = inject(NotificationService);
	private readonly injector = inject(Injector);
	private readonly destroyRef = inject(DestroyRef);

	private readonly received = signal<ReceivedGame | undefined>(undefined);
	private readonly pending = signal<PendingMove | undefined>(undefined);
	private readonly dealing = signal(false);
	private readonly now = signal(performance.now());

	private uuid = '';
	private checkedDeadline: number | undefined;

	readonly isConnected = this.apiSocket.isConnected;

	readonly isDealing = this.dealing.asReadonly();

	readonly game = computed(() => this.received()?.game);

	readonly elapsedMs = computed(() => {
		const received = this.received();

		return undefined === received ? 0 : elapsedAt(received, this.now());
	});

	readonly settled = computed(() => (undefined === this.pending() ? this.game() : undefined));

	readonly unansweredMove = computed<UnansweredMove | null>(() => {
		const pending = this.pending();

		return undefined === pending
			? null
			: { known: pending.request.known, move: pending.request.move, playedAt: pending.playedAt };
	});

	readonly isMoveUnanswered = computed(() => {
		const pending = this.pending();

		return (
			undefined !== pending && (!this.isConnected() || UNANSWERED_MS <= this.now() - pending.at)
		);
	});

	readonly clocked = computed<ClockedGame | undefined>(() => {
		const received = this.received();

		if (undefined === received) {
			return undefined;
		}

		const clocked = clockedGameOf(received.game);
		const sent = this.isConnected() ? this.pending() : undefined;

		return undefined === sent
			? clocked
			: {
					...clocked,
					record: [...clocked.record, sent.request.move],
					elapsedMs: [...clocked.elapsedMs, elapsedAt(received, sent.at)],
				};
	});

	readonly clock = computed<GameClock | undefined>(() => {
		const clocked = this.clocked();

		return undefined === clocked ? undefined : gameClockAt(clocked, this.elapsedMs());
	});

	watch(uuid: string, unanswered: UnansweredMove | null = null): void {
		this.uuid = uuid;
		this.resume(unanswered);

		const leave = this.apiSocket.on('live-game:changed', (game) => {
			this.receive(game);
		});
		const ticker = setInterval(() => {
			this.tick();
		}, TICK_MS);
		const onVisibility = (): void => {
			this.followVisibility();
		};

		document.addEventListener('visibilitychange', onVisibility);

		this.destroyRef.onDestroy(() => {
			leave();
			clearInterval(ticker);
			document.removeEventListener('visibilitychange', onVisibility);
			this.apiSocket.tell('live-game:leave', { uuid });
		});

		effect(
			() => {
				if (this.isConnected()) {
					void untracked(() => this.sync());
				}
			},
			{ injector: this.injector },
		);
	}

	played(move: ChessMove, known: number): void {
		const pending: PendingMove = {
			request: { uuid: this.uuid, known, move: ChessNotation.describeLong(move) },
			at: performance.now(),
			playedAt: new Date(),
		};

		this.pending.set(pending);
		void this.send(pending);
	}

	resign(): void {
		void this.act('live-game:resign', { uuid: this.uuid }, i18nRef(I18n.match.LIVE_RESIGN_ERROR));
	}

	claim(): void {
		void this.act('live-game:claim', { uuid: this.uuid }, i18nRef(I18n.match.LIVE_CLAIM_ERROR));
	}

	proposeDraw(): void {
		void this.act(
			'live-game:offer-draw',
			{ uuid: this.uuid },
			i18nRef(I18n.match.LIVE_DRAW_OFFER_ERROR),
		);
	}

	answerDraw(isAccepted: boolean): void {
		void this.act(
			'live-game:answer-draw',
			{ uuid: this.uuid, isAccepted },
			i18nRef(I18n.match.LIVE_DRAW_ERROR),
		);
	}

	refusalOf(by: PieceColor, back: number): UndoRefusal | undefined {
		const game = this.settled();

		return 'playing' === game?.status && this.isConnected()
			? undoRefusal(clockedGameOf(game), { by, back, nowMs: this.elapsedMs() })
			: 'undo-unavailable';
	}

	canPlay(): boolean {
		return undefined !== this.game();
	}

	canUndo(color: PieceColor, back: number): boolean {
		return undefined === this.refusalOf(color, back);
	}

	askUndo({ known, back, move }: UndoRequest): void {
		void this.deal(
			'live-game:ask-undo',
			{ uuid: this.uuid, known, back, move: ChessNotation.describeLong(move) },
			i18nRef(I18n.match.LIVE_UNDO_ASK_ERROR),
		);
	}

	answerUndo(known: number, isAccepted: boolean): void {
		void this.deal(
			'live-game:answer-undo',
			{ uuid: this.uuid, known, isAccepted },
			i18nRef(I18n.match.LIVE_UNDO_ANSWER_ERROR),
		);
	}

	reply(): Promise<string | undefined> {
		return Promise.resolve(undefined);
	}

	offerDraw(): Promise<boolean> {
		return Promise.resolve(false);
	}

	private resume(unanswered: UnansweredMove | null): void {
		if (null === unanswered) {
			return;
		}

		const { known, move, playedAt } = unanswered;

		this.pending.set({
			request: { uuid: this.uuid, known, move },
			at: performance.now(),
			playedAt,
		});
	}

	private followVisibility(): void {
		if (!isPageVisible()) {
			this.apiSocket.tell('live-game:leave', { uuid: this.uuid });
		} else if (this.isConnected()) {
			void this.sync();
		}
	}

	private async sync(): Promise<void> {
		try {
			const { game } = await this.apiSocket.request('live-game:open', {
				uuid: this.uuid,
				isWatching: isPageVisible(),
			});

			if (undefined !== game) {
				this.receive(game);
			}
		} catch {
			this.retry();

			return;
		}

		const pending = this.pending();

		if (undefined !== pending) {
			await this.send(pending);
		}
	}

	private async send(pending: PendingMove): Promise<void> {
		if (!this.isConnected()) {
			return;
		}

		try {
			this.settle(pending, await this.apiSocket.request('live-game:move', pending.request));
		} catch {
			this.retry();
		}
	}

	private async deal<E extends AnsweredEvent>(
		event: E,
		request: ClientToServerRequest<E>,
		failure: TranslationRef,
	): Promise<void> {
		if (this.dealing()) {
			return;
		}

		this.dealing.set(true);

		try {
			await this.act(event, request, failure);
		} finally {
			this.dealing.set(false);
		}
	}

	private async act<E extends AnsweredEvent>(
		event: E,
		request: ClientToServerRequest<E>,
		failure: TranslationRef,
	): Promise<void> {
		try {
			const reply = await this.apiSocket.request(event, request);

			if (undefined !== reply.game) {
				this.receive(reply.game);
			}

			if ('done' === reply.kind || 'over' === reply.reason) {
				return;
			}
		} catch {
			this.retry();
		}

		this.notificationService.notify(failure);
	}

	private retry(): void {
		if (!this.destroyRef.destroyed && this.isConnected()) {
			void this.sync();
		}
	}

	private settle(pending: PendingMove, reply: LiveGameReply): void {
		const { game } = reply;
		const isWaiting = pending === this.pending();

		if (isWaiting) {
			this.pending.set(undefined);
		}

		if (undefined !== game) {
			this.receive(game);
		}

		const { known, move } = pending.request;
		const isAnswered = 'done' === reply.kind || 'over' === reply.reason;

		if (isWaiting && !isAnswered && move !== game?.record[known]) {
			this.notificationService.notify(i18nRef(I18n.match.LIVE_MOVE_ERROR));
		}
	}

	private receive(game: LiveGame): void {
		const current = this.game();
		const pending = this.pending();

		if (game.uuid !== this.uuid || (undefined !== current && isOlder(game, current))) {
			return;
		}

		if (
			undefined !== pending &&
			('over' === game.status || pending.request.known < game.record.length)
		) {
			const { known, move } = pending.request;

			this.pending.set(undefined);

			if ('playing' === game.status && move !== game.record[known]) {
				this.notificationService.notify(i18nRef(I18n.match.LIVE_MOVE_ERROR));
			}
		}

		this.received.set({ game, at: performance.now() });
	}

	private tick(): void {
		const received = this.received();

		if ('playing' !== received?.game.status) {
			return;
		}

		this.now.set(performance.now());

		const dueAtMs = deadlineOf(this.clock());
		const isOverdue =
			undefined !== dueAtMs && dueAtMs + DEADLINE_MARGIN_MS < elapsedAt(received, this.now());

		if (isOverdue && dueAtMs !== this.checkedDeadline && this.isConnected()) {
			this.checkedDeadline = dueAtMs;
			void this.sync();
		}
	}
}

function isPageVisible(): boolean {
	return 'hidden' !== document.visibilityState;
}

function deadlineOf(clock: GameClock | undefined): number | undefined {
	return undefined === clock ? undefined : Math.min(clock.flagAtMs, clock.answerByMs ?? Infinity);
}

function elapsedAt({ game, at }: ReceivedGame, moment: number): number {
	return 'playing' === game.status ? game.nowMs + Math.max(0, moment - at) : game.nowMs;
}

function isOlder(game: LiveGame, current: LiveGame): boolean {
	return (
		game.record.length < current.record.length ||
		('playing' === game.status && 'over' === current.status)
	);
}
