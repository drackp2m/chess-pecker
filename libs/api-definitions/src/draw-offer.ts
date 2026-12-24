import type { GameColor } from './game';

export const DRAW_OFFER_PAUSE_MOVES = 2;

export interface DrawOffer {
	readonly by: GameColor;
	readonly at: number;
	readonly status: 'pending' | 'declined';
}

export function canOfferDraw(offer: DrawOffer | null, color: GameColor, plies: number): boolean {
	if (color !== offer?.by) {
		return true;
	}

	return 'declined' === offer.status && 2 * DRAW_OFFER_PAUSE_MOVES <= plies - offer.at;
}
