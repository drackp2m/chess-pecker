import { abandonMarginMs, parseTimeControl } from '@chesspecker/api-definitions';
import type { GameColor, LivePresence } from '@chesspecker/api-definitions';
import { Inject, Injectable } from '@nestjs/common';

import { Game } from '../game/game.entity';
import { SocketGateway } from '../socket/socket.gateway';

import { clockOf, lastEventAt } from './util/live-game-clock.util';

interface WatchedGame {
	readonly sockets: Map<string, string>;
	readonly absentSince: Map<string, number>;
}

@Injectable()
export class LiveGamePresenceService {
	private readonly games = new Map<string, WatchedGame>();

	constructor(
		@Inject(SocketGateway)
		private readonly socketGateway: SocketGateway,
	) {}

	enter(uuid: string, socketId: string, userUuid: string): boolean {
		const watched = this.watched(uuid);
		const wasHere = isIn(watched, userUuid);

		watched.sockets.set(socketId, userUuid);
		watched.absentSince.delete(userUuid);

		return !wasHere;
	}

	leave(uuid: string, socketId: string): boolean {
		const watched = this.games.get(uuid);
		const userUuid = watched?.sockets.get(socketId);

		if (undefined === watched || undefined === userUuid) {
			return false;
		}

		watched.sockets.delete(socketId);

		if (0 === watched.sockets.size && 0 === watched.absentSince.size) {
			this.games.delete(uuid);
		}

		return !isIn(watched, userUuid);
	}

	leaveAll(socketId: string): string[] {
		return [...this.games.keys()].filter((uuid) => this.leave(uuid, socketId));
	}

	isHere(uuid: string, userUuid: string): boolean {
		const watched = this.games.get(uuid);

		return undefined !== watched && isIn(watched, userUuid);
	}

	waitingFor(userUuid: string): string[] {
		return [...this.games]
			.filter(([, { sockets, absentSince }]) => 0 < sockets.size && absentSince.has(userUuid))
			.map(([uuid]) => uuid);
	}

	watch(game: Game): void {
		if ('playing' !== game.status) {
			this.games.delete(game.uuid);

			return;
		}

		const watched = this.watched(game.uuid);

		for (const player of [game.white, game.black]) {
			const userUuid = player?.uuid;

			if (
				undefined !== userUuid &&
				!isIn(watched, userUuid) &&
				!watched.absentSince.has(userUuid)
			) {
				watched.absentSince.set(userUuid, Date.now());
			}
		}
	}

	of(game: Game): Record<GameColor, LivePresence> {
		return {
			white: this.presenceOf(game, 'white'),
			black: this.presenceOf(game, 'black'),
		};
	}

	private watched(uuid: string): WatchedGame {
		const watched = this.games.get(uuid) ?? { sockets: new Map(), absentSince: new Map() };

		this.games.set(uuid, watched);

		return watched;
	}

	private presenceOf(game: Game, color: GameColor): LivePresence {
		const userUuid = game[color]?.uuid;
		const watched = this.games.get(game.uuid);

		if (undefined === userUuid) {
			return { state: 'offline', claimAtMs: null };
		}

		if (this.isHere(game.uuid, userUuid)) {
			return { state: 'here', claimAtMs: null };
		}

		return {
			state: this.socketGateway.isOnline(userUuid) ? 'away' : 'offline',
			claimAtMs: claimAtMs(game, color, watched?.absentSince.get(userUuid)),
		};
	}
}

function isIn({ sockets }: WatchedGame, userUuid: string): boolean {
	return [...sockets.values()].includes(userUuid);
}

function claimAtMs(game: Game, color: GameColor, absentSince: number | undefined): number | null {
	const control = parseTimeControl(game.timeControl ?? '');
	const margin = undefined === control ? undefined : abandonMarginMs(control);
	const turnAt = lastEventAt(game);

	if (
		undefined === absentSince ||
		undefined === margin ||
		'playing' !== game.status ||
		color !== clockOf(game, turnAt)?.turn
	) {
		return null;
	}

	return Math.max(turnAt, absentSince - game.createdAt.getTime()) + margin;
}
