import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PieceColor } from '@app/definition/chess.type';
import { DrawOfferModalComponent } from '@app/page/match/component/draw-offer-modal/draw-offer-modal.component';
import { LocalOpponent } from '@app/page/match/service/local-opponent';
import { OpponentTurn } from '@app/page/match/service/match-opponent';
import { ModalStore } from '@app/store/modal.store';
import { ChessFen } from '@app/util/chess/chess-fen';

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

function createOpponent(isAccepted: boolean) {
	const modal = { setInput: vi.fn(), instance: { onClose$: of(isAccepted) } };
	const modalStore = { open: vi.fn(() => Promise.resolve(modal)) };

	TestBed.configureTestingModule({
		providers: [LocalOpponent, { provide: ModalStore, useValue: modalStore }],
	});

	return { opponent: TestBed.inject(LocalOpponent), modalStore, modal };
}

function turnOf(fen: string, orientation: PieceColor): OpponentTurn {
	const position = ChessFen.parse(fen);

	return { start: position, moves: [], position, orientation };
}

describe('LocalOpponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('never answers a move, since both sides play from the board', async () => {
		const { opponent, modalStore } = createOpponent(false);

		expect(await opponent.reply()).toBeUndefined();
		expect(modalStore.open).not.toHaveBeenCalled();
	});

	it('asks black about a draw white offers, turned towards the top of the board', async () => {
		const { opponent, modalStore, modal } = createOpponent(true);

		expect(await opponent.offerDraw(turnOf(ChessFen.serialize(ChessFen.initial()), 'white'))).toBe(
			true,
		);
		expect(modalStore.open).toHaveBeenCalledWith(DrawOfferModalComponent, { isUpsideDown: true });
		expect(modal.setInput).toHaveBeenCalledWith('offeredBy', 'white');
	});

	it('asks white about a draw black offers, upright at the bottom of the board', async () => {
		const { opponent, modalStore, modal } = createOpponent(false);

		expect(await opponent.offerDraw(turnOf(AFTER_E4, 'white'))).toBe(false);
		expect(modalStore.open).toHaveBeenCalledWith(DrawOfferModalComponent, { isUpsideDown: false });
		expect(modal.setInput).toHaveBeenCalledWith('offeredBy', 'black');
	});

	it('turns the question towards white once the board has been flipped', async () => {
		const { opponent, modalStore } = createOpponent(false);

		await opponent.offerDraw(turnOf(AFTER_E4, 'black'));

		expect(modalStore.open).toHaveBeenCalledWith(DrawOfferModalComponent, { isUpsideDown: true });
	});
});
