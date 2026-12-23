import { Injectable } from '@angular/core';

import { MatchOpponent } from '@app/page/play/service/match-opponent';

@Injectable()
export class SpectatorOpponent implements MatchOpponent {
	readonly kind = 'spectator';

	readonly allowsAssistance = true;

	reply(): Promise<string | undefined> {
		return Promise.resolve(undefined);
	}

	offerDraw(): Promise<boolean> {
		return Promise.resolve(false);
	}
}
