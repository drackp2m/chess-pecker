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
import { gameClockAt } from '@chesspecker/api-definitions';
import type {
	GameClock,
	LiveGame,
	LiveGameReply,
	PlayLiveMoveRequest,
} from '@chesspecker/api-definitions';
import { ChessFen, ChessMove, ChessNotation } from '@chesspecker/chess';

import { I18n, i18nRef } from '@app/i18n';
import { MatchOpponent } from '@app/page/play/service/match-opponent';
import { ApiSocketService } from '@app/service/api-socket.service';
import { NotificationService } from '@app/service/notification.service';

interface ReceivedGame {
	readonly game: LiveGame;
	readonly at: number;
}

interface PendingMove {
	readonly request: PlayLiveMoveRequest;
	readonly at: number;
}

const TICK_MS = 100;
const FLAG_MARGIN_MS = 300;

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
	private readonly now = signal(performance.now());

	private uuid = '';
	private checkedFlagAt: number | undefined;

	readonly isConnected = this.apiSocket.isConnected;

	readonly game = computed(() => this.received()?.game);

	readonly settled = computed(() => (undefined === this.pending() ? this.game() : undefined));

	readonly clock = computed<GameClock | undefined>(() => {
		const received = this.received();

		if (undefined === received) {
			return undefined;
		}

		const { game } = received;
		const sent = this.isConnected() ? this.pending() : undefined;

		return gameClockAt(
			{
				timeControl: game.timeControl,
				startTurn: ChessFen.parse(game.startFen).turn,
				elapsedMs:
					undefined === sent ? game.elapsedMs : [...game.elapsedMs, elapsedAt(received, sent.at)],
			},
			elapsedAt(received, this.now()),
		);
	});

	watch(uuid: string): void {
		this.uuid = uuid;

		const leave = this.apiSocket.on('live-game:changed', (game) => {
			this.receive(game);
		});
		const ticker = setInterval(() => {
			this.tick();
		}, TICK_MS);

		this.destroyRef.onDestroy(() => {
			leave();
			clearInterval(ticker);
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
		};

		this.pending.set(pending);
		void this.send(pending);
	}

	resign(): void {
		void this.sendResignation();
	}

	reply(): Promise<string | undefined> {
		return Promise.resolve(undefined);
	}

	offerDraw(): Promise<boolean> {
		return Promise.resolve(false);
	}

	private async sync(): Promise<void> {
		try {
			const { game } = await this.apiSocket.request('live-game:open', { uuid: this.uuid });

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

	private async sendResignation(): Promise<void> {
		try {
			const reply = await this.apiSocket.request('live-game:resign', { uuid: this.uuid });

			if (undefined !== reply.game) {
				this.receive(reply.game);
			}

			if ('done' === reply.kind || 'over' === reply.reason) {
				return;
			}
		} catch {
			this.retry();
		}

		this.notificationService.notify(i18nRef(I18n.match.LIVE_RESIGN_ERROR));
	}

	private retry(): void {
		if (!this.destroyRef.destroyed && this.isConnected()) {
			void this.sync();
		}
	}

	private settle(pending: PendingMove, reply: LiveGameReply): void {
		const { game } = reply;

		if (pending === this.pending()) {
			this.pending.set(undefined);
		}

		if (undefined !== game) {
			this.receive(game);
		}

		const { known, move } = pending.request;
		const isAnswered = 'done' === reply.kind || 'over' === reply.reason;

		if (!isAnswered && move !== game?.record[known]) {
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
			this.pending.set(undefined);
		}

		this.received.set({ game, at: performance.now() });
	}

	private tick(): void {
		const received = this.received();

		if ('playing' !== received?.game.status) {
			return;
		}

		this.now.set(performance.now());

		const flagAtMs = this.clock()?.flagAtMs;
		const isFlagDown =
			undefined !== flagAtMs && flagAtMs + FLAG_MARGIN_MS < elapsedAt(received, this.now());

		if (isFlagDown && flagAtMs !== this.checkedFlagAt && this.isConnected()) {
			this.checkedFlagAt = flagAtMs;
			void this.sync();
		}
	}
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
