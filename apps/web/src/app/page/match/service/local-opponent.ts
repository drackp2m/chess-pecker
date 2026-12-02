import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { DrawOfferModalComponent } from '@app/page/match/component/draw-offer-modal/draw-offer-modal.component';
import { MatchOpponent, OpponentTurn } from '@app/page/match/service/match-opponent';
import { ModalStore } from '@app/store/modal.store';

@Injectable()
export class LocalOpponent implements MatchOpponent {
	readonly kind = 'local';

	readonly allowsAssistance = true;

	private readonly modalStore = inject(ModalStore);

	reply(): Promise<string | undefined> {
		return Promise.resolve(undefined);
	}

	async offerDraw(turn: OpponentTurn): Promise<boolean> {
		const offeredBy = turn.position.turn;
		const asked = 'white' === offeredBy ? 'black' : 'white';
		const modal = await this.modalStore.open(DrawOfferModalComponent, {
			isUpsideDown: asked !== turn.orientation,
		});

		modal.setInput('offeredBy', offeredBy);

		return firstValueFrom(modal.instance.onClose$);
	}
}
