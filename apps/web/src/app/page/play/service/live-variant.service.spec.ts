import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import type { LiveGame } from '@chesspecker/api-definitions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_MOVE_SPEED } from '@app/definition/move-speed.type';
import { I18n } from '@app/i18n';
import { FriendOpponent } from '@app/page/play/service/friend-opponent';
import { GAME_DATA } from '@app/page/play/service/game.resolver';
import { LiveMatchService } from '@app/page/play/service/live-match.service';
import { LiveVariantService } from '@app/page/play/service/live-variant.service';
import { MATCH_OPPONENT } from '@app/page/play/service/match-opponent';
import { MatchStore } from '@app/page/play/store/match.store';
import { ApiSocketService } from '@app/service/api-socket.service';
import { BoardPreferenceService } from '@app/service/board-preference.service';
import { NotificationService } from '@app/service/notification.service';
import { SessionStore } from '@app/store/session.store';
import { SERVER_GAME, gameDetail, liveGame } from '@app/testing/game.harness';
import { fakeLiveSocket } from '@app/testing/live-socket.harness';
import { OpenedGame } from '@app/use-case/open-game.use-case';

const OPENED: OpenedGame = {
	kind: 'seen',
	game: gameDetail({
		kind: 'friend',
		record: [],
		black: { kind: 'user', user: { uuid: 'uuid-bob', username: 'bob', avatar: null } },
	}),
};

const ANSWERED = liveGame({
	record: ['e2e4', 'e7e5'],
	elapsedMs: [3_000, 10_000],
	nowMs: 12_000,
});

const WAITING = liveGame({
	record: ['e2e4', 'e7e5', -2],
	elapsedMs: [3_000, 10_000, 12_000],
	nowMs: 17_000,
});

async function flush(): Promise<void> {
	TestBed.tick();
	await vi.advanceTimersByTimeAsync(0);
	TestBed.tick();
}

async function openAs(uuid: string, game: LiveGame) {
	const socket = fakeLiveSocket();

	TestBed.configureTestingModule({
		providers: [
			FriendOpponent,
			LiveMatchService,
			LiveVariantService,
			MatchStore,
			{ provide: MATCH_OPPONENT, useExisting: FriendOpponent },
			{ provide: ActivatedRoute, useValue: { snapshot: { data: { [GAME_DATA]: OPENED } } } },
			{ provide: ApiSocketService, useValue: socket },
			{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
			{ provide: NotificationService, useValue: { notify: vi.fn() } },
			{ provide: SessionStore, useValue: { user: signal({ uuid, username: uuid }) } },
		],
	});

	const variant = TestBed.inject(LiveVariantService);
	const store = TestBed.inject(MatchStore);

	socket.request.mockResolvedValueOnce({ kind: 'done', game });
	TestBed.inject(LiveMatchService).open();
	await flush();

	return { variant, store, socket };
}

function draftQueenPawn(store: MatchStore): void {
	store.rewind();
	store.selectSquare('d2');
	store.selectSquare('d4');
}

describe('LiveVariantService', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		TestBed.resetTestingModule();
		vi.useRealTimers();
	});

	it('says nothing at the end of the line, nor at a move of the rival', async () => {
		const { variant, store } = await openAs('uuid-ada', ANSWERED);

		expect(variant.notice()).toBeUndefined();

		store.stepBackward();

		expect(variant.notice()).toBeUndefined();
	});

	it('hints at the own last move that it can be changed', async () => {
		const { variant, store } = await openAs('uuid-ada', ANSWERED);

		store.rewind();

		expect(variant.notice()).toEqual({ kind: 'tip', text: { key: I18n.match.VARIANT_HINT } });
	});

	it('explains why it cannot be changed after a refusal', async () => {
		const { variant, store } = await openAs(
			'uuid-ada',
			liveGame({ record: ['e2e4', -1, 1], elapsedMs: [1_000, 2_000, 3_000], nowMs: 4_000 }),
		);

		store.rewind();

		expect(variant.notice()?.text.key).toBe(I18n.match.VARIANT_TOO_SOON);
		expect(store.canMove()).toBe(false);
	});

	it('names the draft and its cost, and asks for it', async () => {
		const { variant, store, socket } = await openAs('uuid-ada', ANSWERED);

		draftQueenPawn(store);

		expect(variant.notice()).toEqual({
			kind: 'draft',
			text: {
				key: I18n.match.VARIANT_DRAFT,
				params: { username: 'bob', san: 'd4', original: 'e4' },
			},
		});
		expect(variant.cost()).toBe('0:07');
		expect(variant.canAsk()).toBe(true);

		variant.ask();

		expect(socket.request).toHaveBeenLastCalledWith('live-game:ask-variant', {
			uuid: SERVER_GAME,
			known: 2,
			back: 2,
			move: 'd2d4',
		});
	});

	it('goes back to the game when the draft is discarded', async () => {
		const { variant, store } = await openAs('uuid-ada', ANSWERED);

		draftQueenPawn(store);
		variant.discard();

		expect(store.isLive()).toBe(true);
		expect(variant.notice()).toBeUndefined();
	});

	it('tells whoever asked what waits and for how long', async () => {
		const { variant } = await openAs('uuid-ada', { ...WAITING, pendingVariant: 'd2d4' });

		expect(variant.notice()).toEqual({
			kind: 'sent',
			text: { key: I18n.match.VARIANT_SENT, params: { san: 'd4', original: 'e4' } },
		});
		expect(variant.wait()).toBe('0:10');
		expect(variant.bonus()).toBeUndefined();
	});

	it('tells the rival what is undone and what answering now is worth, but not the variant', async () => {
		const { variant, socket } = await openAs('uuid-bob', WAITING);

		expect(variant.notice()).toEqual({
			kind: 'received',
			text: {
				key: I18n.match.VARIANT_RECEIVED,
				params: { username: 'ada', original: 'e4' },
			},
		});
		expect(variant.wait()).toBe('0:10');
		expect(variant.bonus()).toBe('0:14');

		variant.answer(true);

		expect(socket.request).toHaveBeenLastCalledWith('live-game:answer-variant', {
			uuid: SERVER_GAME,
			known: 3,
			isAccepted: true,
		});
	});

	it('has neither window nor bonus when each move has its own deadline', async () => {
		const { variant } = await openAs('uuid-bob', { ...WAITING, timeControl: '1/86400' });

		expect(variant.notice()?.kind).toBe('received');
		expect(variant.wait()).toBeUndefined();
		expect(variant.bonus()).toBeUndefined();
	});
});
