import type { DrawOffer } from '@chesspecker/api-definitions';
import type { ChessEvent } from '@chesspecker/chess';
import { describe, expect, it } from 'vitest';

import { liveGame } from '@app/testing/game.harness';
import { hasGoneOn, newsOf } from '@app/util/live-game-news';

const RIVAL_OFFER: DrawOffer = { by: 'black', at: 2, status: 'pending' };

const MY_OFFER: DrawOffer = { by: 'white', at: 1, status: 'pending' };

function game(record: ChessEvent[], drawOffer: DrawOffer | null = null) {
	return liveGame({ record, drawOffer });
}

describe('hasGoneOn', () => {
	it('does not mind who comes and goes', () => {
		const before = game(['e2e4']);
		const after = {
			...before,
			presence: { ...before.presence, black: { state: 'offline', claimAtMs: 5_000 } as const },
		};

		expect(hasGoneOn(before, after)).toBe(false);
	});

	it('notices the moves and the draw offers', () => {
		expect(hasGoneOn(game(['e2e4']), game(['e2e4', 'e7e5']))).toBe(true);
		expect(hasGoneOn(game(['e2e4']), game(['e2e4'], MY_OFFER))).toBe(true);
		expect(
			hasGoneOn(game(['e2e4'], MY_OFFER), game(['e2e4'], { ...MY_OFFER, status: 'declined' })),
		).toBe(true);
	});
});

describe('newsOf', () => {
	it('has nothing to say about what I did somewhere else', () => {
		expect(newsOf(game([]), game(['e2e4']), 'white')).toBeUndefined();
		expect(newsOf(game(['e2e4']), game(['e2e4'], MY_OFFER), 'white')).toBeUndefined();
		expect(newsOf(game(['e2e4']), game(['e2e4', -1]), 'white')).toBeUndefined();
	});

	it('has nothing to say when a game comes back older than it was', () => {
		expect(newsOf(game(['e2e4', 'e7e5']), game(['e2e4']), 'black')).toBeUndefined();
	});

	it('says what the rival played', () => {
		expect(newsOf(game(['e2e4']), game(['e2e4', 'g8f6']), 'white')).toEqual({
			kind: 'moved',
			san: 'Nf6',
		});
	});

	it('tells the move of the rival before how my offer ended', () => {
		const after = game(['e2e4', 'e7e5'], { ...MY_OFFER, status: 'declined' });

		expect(newsOf(game(['e2e4'], MY_OFFER), after, 'white')).toEqual({ kind: 'moved', san: 'e5' });
	});

	it('says once that the rival offers a draw', () => {
		const record = ['e2e4', 'e7e5'];
		const offered = game(record, RIVAL_OFFER);

		expect(newsOf(game(record), offered, 'white')).toEqual({ kind: 'draw-offered' });
		expect(newsOf(offered, offered, 'white')).toBeUndefined();
	});

	it('says that the rival declined my offer', () => {
		const declined = game(['e2e4'], { ...MY_OFFER, status: 'declined' });

		expect(newsOf(game(['e2e4'], MY_OFFER), declined, 'white')).toEqual({ kind: 'draw-declined' });
	});

	it('names the move the rival wants to undo', () => {
		const record = ['e2e4', 'e7e5'];

		expect(newsOf(game(record), game([...record, -1]), 'white')).toEqual({
			kind: 'undo-asked',
			san: 'e5',
		});
	});

	it('says how the rival answered when I asked to undo', () => {
		const asked = game(['e2e4', -1]);

		expect(newsOf(asked, game(['e2e4', -1, 'd2d4']), 'white')).toEqual({ kind: 'undo-accepted' });
		expect(newsOf(asked, game(['e2e4', -1, 1]), 'white')).toEqual({ kind: 'undo-declined' });
	});
});
