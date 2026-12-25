import { DestroyRef, Injectable, Injector, effect, inject, untracked } from '@angular/core';

import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { ApiSocketService } from '@app/service/api-socket.service';
import { NotificationService } from '@app/service/notification.service';
import { SessionStore } from '@app/store/session.store';
import { ClockText } from '@app/util/clock-text';
import { hasClock } from '@app/util/has-clock';

interface Cut {
	readonly at: number;
	readonly ticker: ReturnType<typeof setInterval>;
	notice?: string;
	retriedAt?: number;
}

const TICK_MS = 1_000;
const GRACE_MS = 3_000;
const RETRYING_MS = 2_000;

@Injectable()
export class LostConnectionNoticeService {
	private readonly opponent = inject(FriendOpponent);
	private readonly apiSocket = inject(ApiSocketService);
	private readonly session = inject(SessionStore);
	private readonly notificationService = inject(NotificationService);
	private readonly injector = inject(Injector);
	private readonly destroyRef = inject(DestroyRef);

	private cut: Cut | undefined;

	watch(timeControl: string): void {
		if (!hasClock(timeControl)) {
			return;
		}

		effect(
			() => {
				const isCut = 'playing' === this.opponent.game()?.status && !this.opponent.isConnected();

				untracked(() => {
					if (isCut) {
						this.start();
					} else {
						this.stop();
					}
				});
			},
			{ injector: this.injector },
		);

		this.destroyRef.onDestroy(() => {
			this.stop();
		});
	}

	private start(): void {
		this.cut ??= {
			at: Date.now(),
			ticker: setInterval(() => {
				this.tick();
			}, TICK_MS),
		};
	}

	private stop(): void {
		if (undefined === this.cut) {
			return;
		}

		const { ticker, notice } = this.cut;

		this.cut = undefined;
		clearInterval(ticker);

		if (undefined !== notice) {
			this.notificationService.dismiss(notice);
		}
	}

	private tick(): void {
		const { cut } = this;

		if (undefined === cut || Date.now() - cut.at < GRACE_MS) {
			return;
		}

		const message = messageOf(cut);

		if (undefined !== cut.notice) {
			this.notificationService.updateMessage(cut.notice, message);

			return;
		}

		cut.notice = this.notificationService.notify(message, {
			timeout: null,
			action: {
				label: i18nRef(I18n.common.RETRY),
				keepsOpen: true,
				callback: () => {
					this.retry();
				},
			},
		});
	}

	private retry(): void {
		if (undefined === this.cut) {
			return;
		}

		this.cut.retriedAt = Date.now();
		this.tick();

		if (this.session.isAuthenticated()) {
			this.apiSocket.reconnect();
		} else {
			void this.session.retry();
		}
	}
}

function messageOf({ at, retriedAt }: Cut): TranslationRef {
	const now = Date.now();
	const time = ClockText.elapsed(now - at);
	const isRetrying = undefined !== retriedAt && now - retriedAt < RETRYING_MS;

	return isRetrying
		? i18nRef(I18n.match.LIVE_OFFLINE_RETRYING, { time })
		: i18nRef(I18n.match.LIVE_OFFLINE, { time });
}
