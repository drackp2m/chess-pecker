import type { GameRejection, PushGamesResult } from '@chesspecker/api-definitions';

export class GamePushOutcome {
	private readonly uuids: Record<string, string> = {};

	private readonly rejected: GameRejection[] = [];

	constructor(private readonly receivedAt: Date) {}

	keep(clientRef: string, uuid: string): void {
		this.uuids[clientRef] = uuid;
	}

	reject(clientRef: string, reason: string): void {
		this.rejected.push({ clientRef, reason });
	}

	toResult(): PushGamesResult {
		return {
			receivedAt: this.receivedAt.toISOString(),
			uuids: this.uuids,
			rejected: this.rejected,
		};
	}
}
