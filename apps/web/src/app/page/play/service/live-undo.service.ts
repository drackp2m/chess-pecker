import { Injectable, computed, inject } from '@angular/core';
import { parseTimeControl, undoBonusMs } from '@chesspecker/api-definitions';
import type { UndoRefusal } from '@chesspecker/api-definitions';

import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';
import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import {
	LiveMatchService,
	injectLiveSeat,
	requireLiveSeat,
} from '@app/page/play/service/live-match.service';
import { pendingNames, undoCostMs } from '@app/page/play/store/live-undo';
import { MatchStore } from '@app/page/play/store/match.store';
import { ClockText } from '@app/util/clock-text';

export interface UndoNotice {
	readonly kind: 'tip' | 'draft' | 'sent' | 'received';
	readonly text: TranslationRef;
}

export function injectLiveUndo(): LiveUndoService | undefined {
	return undefined === injectLiveSeat() ? undefined : inject(LiveUndoService);
}

@Injectable()
export class LiveUndoService {
	private readonly store = inject(MatchStore);
	private readonly opponent = inject(FriendOpponent);
	private readonly match = inject(LiveMatchService);
	private readonly seat = requireLiveSeat();

	private readonly username = this.seat.rival.username;

	private readonly back = computed(() => this.store.moves().length - this.store.cursor());

	private readonly refusal = computed(() => this.opponent.refusalOf(this.seat.color, this.back()));

	private readonly draft = computed(() =>
		undefined === this.pending() && !this.store.isExploring()
			? this.store.undo()?.moves.at(-1)
			: undefined,
	);

	private readonly pending = computed(() => {
		const standing = this.match.undoStanding();

		return 'refused' === standing ? undefined : standing;
	});

	private readonly pendingText = computed<UndoNotice | undefined>(() => {
		const game = this.opponent.game();
		const kind = this.pending();

		if (undefined === game || undefined === kind) {
			return undefined;
		}

		const { original, san } = pendingNames(game);
		const { username } = this;

		return {
			kind,
			text:
				'sent' === kind
					? i18nRef(I18n.match.UNDO_SENT, { san, original })
					: i18nRef(I18n.match.UNDO_RECEIVED, { username, original }),
		};
	});

	private readonly draftText = computed<UndoNotice | undefined>(() => {
		const san = this.draft()?.san;
		const original = this.store.moves()[this.store.cursor()]?.san;
		const { username } = this;

		return undefined === san || undefined === original
			? undefined
			: { kind: 'draft', text: i18nRef(I18n.match.UNDO_DRAFT, { username, san, original }) };
	});

	private readonly tipText = computed<UndoNotice | undefined>(() => {
		const text = this.store.isLive() ? undefined : tipFor(this.refusal());

		return undefined === text || this.store.isExploring() ? undefined : { kind: 'tip', text };
	});

	readonly notice = computed(() =>
		this.match.isOngoing() ? (this.pendingText() ?? this.draftText() ?? this.tipText()) : undefined,
	);

	readonly isAsking = computed(() => {
		const kind = this.notice()?.kind;

		return 'draft' === kind || 'received' === kind;
	});

	readonly canAsk = computed(() => undefined === this.refusal() && !this.opponent.isDealing());

	readonly canAnswer = computed(() => !this.opponent.isDealing());

	readonly blocked = computed<TranslationRef | undefined>(() => {
		const refusal = this.refusal();

		return undefined === this.draft() || undefined === refusal ? undefined : tipFor(refusal);
	});

	readonly cost = computed(() => {
		const clocked = this.opponent.clocked();

		return undefined === clocked || undefined === this.draft() || undefined !== this.refusal()
			? undefined
			: seconds(undoCostMs(clocked, this.seat.color, this.back(), this.opponent.elapsedMs()));
	});

	readonly wait = computed(() => {
		const answerByMs = this.opponent.clock()?.answerByMs;

		return undefined === answerByMs || !this.hasWindow()
			? undefined
			: seconds(answerByMs - this.opponent.elapsedMs());
	});

	readonly bonus = computed(() => {
		const clocked = this.opponent.clocked();
		const control = parseTimeControl(clocked?.timeControl ?? '');
		const askedAt = clocked?.elapsedMs.at(-1);

		return 'received' === this.pending() && undefined !== control && undefined !== askedAt
			? seconds(undoBonusMs(control, this.opponent.elapsedMs() - askedAt))
			: undefined;
	});

	ask(): void {
		const move = this.draft();

		if (undefined !== move) {
			this.opponent.askUndo({
				known: this.store.record().length,
				back: this.back(),
				move,
			});
		}
	}

	discard(): void {
		this.store.dropUndo(this.store.moves().length);
	}

	answer(isAccepted: boolean): void {
		this.opponent.answerUndo(this.store.record().length, isAccepted);
	}

	private hasWindow(): boolean {
		return 'clock' === parseTimeControl(this.opponent.clocked()?.timeControl ?? '')?.kind;
	}
}

function tipFor(refusal: UndoRefusal | undefined): TranslationRef | undefined {
	switch (refusal) {
		case undefined:
			return i18nRef(I18n.match.UNDO_HINT);
		case 'undo-spent':
			return i18nRef(I18n.match.UNDO_SPENT);
		case 'too-soon':
			return i18nRef(I18n.match.UNDO_TOO_SOON);
		case 'undo-short-of-time':
			return i18nRef(I18n.match.UNDO_SHORT_OF_TIME);
		default:
			return undefined;
	}
}

function seconds(ms: number): string | undefined {
	return 0 < ms ? ClockText.countdown(ms) : undefined;
}
