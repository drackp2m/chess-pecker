import type { LiveGame, LiveGameReply } from '@chesspecker/api-definitions';
import { EntityManager, LockMode } from '@mikro-orm/core';
import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';

import { Game } from '../game/game.entity';
import { SocketGateway } from '../socket/socket.gateway';

import { LiveGamePresenceService } from './live-game-presence.service';
import { clockOf, elapsedNow, hasFlagFallen } from './util/live-game-clock.util';
import { LiveGameVerdict, colorOf, dropFlag } from './util/live-game-rules.util';
import { presentLiveGame } from './util/live-game.util';

export interface LiveGameTarget {
	readonly uuid: string;
	readonly userUuid?: string;
}

export type LiveGameChange = (game: Game, nowMs: number) => LiveGameVerdict;

type LiveGameOutcome = LiveGameVerdict | 'flagged' | 'unchanged';

interface JudgedGame {
	readonly game: Game;
	readonly outcome: LiveGameOutcome;
}

const FLAG_MARGIN_MS = 20;

@Injectable()
export class LiveGameRefereeService implements OnModuleDestroy {
	private readonly flags = new Map<string, NodeJS.Timeout>();

	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(SocketGateway)
		private readonly socketGateway: SocketGateway,
		@Inject(LiveGamePresenceService)
		private readonly liveGamePresenceService: LiveGamePresenceService,
	) {}

	onModuleDestroy(): void {
		for (const flag of this.flags.values()) {
			clearTimeout(flag);
		}

		this.flags.clear();
	}

	async settle(target: LiveGameTarget): Promise<LiveGame | undefined> {
		const judged = await this.judge(target, undefined);

		if (undefined === judged) {
			return undefined;
		}

		if (isWorthTelling(judged)) {
			this.publish(judged.game);
		}

		return this.present(judged.game);
	}

	async announce(target: LiveGameTarget): Promise<LiveGame | undefined> {
		const judged = await this.judge(target, undefined);

		if (undefined === judged) {
			return undefined;
		}

		if (isWorthTelling(judged) || 'playing' === judged.game.status) {
			this.publish(judged.game);
		}

		return this.present(judged.game);
	}

	async change(target: LiveGameTarget, change: LiveGameChange): Promise<LiveGameReply> {
		const judged = await this.judge(target, change);

		if (undefined === judged) {
			return { kind: 'refused', reason: 'not-found' };
		}

		if (isWorthTelling(judged)) {
			this.publish(judged.game);
		}

		const { outcome } = judged;
		const game = this.present(judged.game);

		if ('changed' === outcome || 'unchanged' === outcome) {
			return { kind: 'done', game };
		}

		return { kind: 'refused', reason: 'flagged' === outcome ? 'over' : outcome, game };
	}

	private async judge(
		{ uuid, userUuid }: LiveGameTarget,
		change: LiveGameChange | undefined,
	): Promise<JudgedGame | undefined> {
		const judged = await this.entityManager.fork().transactional(async (entityManager) => {
			const game = await entityManager.findOne(
				Game,
				{ uuid, kind: 'friend' },
				{ lockMode: LockMode.PESSIMISTIC_WRITE },
			);

			if (null === game || (undefined !== userUuid && undefined === colorOf(game, userUuid))) {
				return undefined;
			}

			const outcome = decide(game, change);

			await entityManager.populate(game, ['white', 'black']);

			return { game, outcome };
		});

		if (undefined !== judged) {
			this.watchFlag(judged.game);
			this.liveGamePresenceService.watch(judged.game);
		}

		return judged;
	}

	private present(game: Game): LiveGame {
		return presentLiveGame(game, this.liveGamePresenceService.of(game));
	}

	private publish(game: Game): void {
		try {
			for (const player of [game.white, game.black]) {
				if (undefined !== player && null !== player) {
					this.socketGateway.toUser(player.uuid).emit('live-game:changed', this.present(game));
				}
			}
		} catch (error) {
			Logger.warn(
				`Could not announce game ${game.uuid}: ${String(error)}`,
				LiveGameRefereeService.name,
			);
		}
	}

	private watchFlag(game: Game): void {
		const { uuid } = game;
		const nowMs = elapsedNow(game);
		const clock = 'playing' === game.status ? clockOf(game, nowMs) : undefined;

		clearTimeout(this.flags.get(uuid));
		this.flags.delete(uuid);

		if (undefined === clock) {
			return;
		}

		const flag = setTimeout(
			() => {
				this.flags.delete(uuid);
				this.settle({ uuid }).catch((error: unknown) => {
					Logger.error(
						`Could not end game ${uuid} on time: ${String(error)}`,
						LiveGameRefereeService.name,
					);
				});
			},
			Math.max(0, clock.flagAtMs - nowMs) + FLAG_MARGIN_MS,
		);

		this.flags.set(uuid, flag);
	}
}

function isWorthTelling({ outcome }: JudgedGame): boolean {
	return 'changed' === outcome || 'flagged' === outcome;
}

function decide(game: Game, change: LiveGameChange | undefined): LiveGameOutcome {
	const nowMs = elapsedNow(game);

	if (hasFlagFallen(game, nowMs)) {
		dropFlag(game, nowMs);

		return 'flagged';
	}

	if (undefined === change) {
		return 'unchanged';
	}

	return 'playing' === game.status ? change(game, nowMs) : 'over';
}
