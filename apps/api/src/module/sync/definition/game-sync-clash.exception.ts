import { SYNC_CLASH_REASON } from '@chesspecker/api-definitions';
import type { GameSyncClash, GameSyncClashResponse } from '@chesspecker/api-definitions';
import { HttpException, HttpStatus } from '@nestjs/common';

export class GameSyncClashException extends HttpException {
	readonly clash: GameSyncClash;

	constructor(clientRef: string, uuid: string) {
		const clash: GameSyncClash = { entity: 'game', clientRef, uuid };
		const response: GameSyncClashResponse = {
			message: SYNC_CLASH_REASON,
			statusCode: HttpStatus.CONFLICT,
			clash,
		};

		super(response, HttpStatus.CONFLICT);

		this.clash = clash;
	}
}
