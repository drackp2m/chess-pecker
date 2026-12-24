import type { LiveGame, LiveGameReply } from '@chesspecker/api-definitions';
import { EntityManager, LockMode } from '@mikro-orm/core';
import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';

import { Game } from '../game/game.entity';
import { SocketGateway } from '../socket/socket.gateway';

import { LiveGamePresenceService } from './live-game-presence.service';
import { deadlineOf, elapsedNow, hasFlagFallen } from './util/live-game-clock.util';
import { LiveGameVerdict, colorOf, dropFlag } from './util/live-game-rules.util';
import { lapseVariant } from './util/live-game-variant.util';
import { presentLiveGame } from './util/live-game.util';

export interface LiveGameTarget {
	readonly uuid: string;
	readonly userUuid?: string;
}

export type LiveGameChange = (game: Game, nowMs: number) => LiveGameVerdict;

type LiveGameOutcome = LiveGameVerdict | 'flagged' | 'unchanged';

interface LiveGameDecision {
	readonly outcome: LiveGameOutcome;
	readonly isNews: boolean;
}

interface JudgedGame extends LiveGameDecision {
	readonly game: Game;
}

const DEADLINE_MARGIN_MS = 20;

@Injectable()
export class LiveGameRefereeService implements OnModuleDestroy {
	private readonly deadlines = new Map<string, NodeJS.Timeout>();

	constructor(
		@Inject(EntityManager)
		private readonly entityManager: EntityManager,
		@Inject(SocketGateway)
		private readonly socketGateway: SocketGateway,
		@Inject(LiveGamePresenceService)
		private readonly liveGamePresenceService: LiveGamePresenceService,
	) {}

	onModuleDestroy(): void {
		for (const deadline of this.deadlines.values()) {
			clearTimeout(deadline);
		}

		this.deadlines.clear();
	}

	async settle(target: LiveGameTarget): Promise<LiveGame | undefined> {
		const judged = await this.judge(target, undefined);

		if (undefined === judged) {
			return undefined;
		}

		if (judged.isNews) {
			this.publish(judged.game);
		}

		return this.present(judged.game, target.userUuid);
	}

	async announce(target: LiveGameTarget): Promise<LiveGame | undefined> {
		const judged = await this.judge(target, undefined);

		if (undefined === judged) {
			return undefined;
		}

		if (judged.isNews || 'playing' === judged.game.status) {
			this.publish(judged.game);
		}

		return this.present(judged.game, target.userUuid);
	}

	async change(target: LiveGameTarget, change: LiveGameChange): Promise<LiveGameReply> {
		const judged = await this.judge(target, change);

		if (undefined === judged) {
			return { kind: 'refused', reason: 'not-found' };
		}

		if (judged.isNews) {
			this.publish(judged.game);
		}

		const { outcome } = judged;
		const game = this.present(judged.game, target.userUuid);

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

			const decision = decide(game, change);

			await entityManager.populate(game, ['white', 'black']);

			return { game, ...decision };
		});

		if (undefined !== judged) {
			this.watchDeadline(judged.game);
			this.liveGamePresenceService.watch(judged.game);
		}

		return judged;
	}

	private present(game: Game, userUuid: string | undefined): LiveGame {
		return presentLiveGame(game, this.liveGamePresenceService.of(game), userUuid);
	}

	private publish(game: Game): void {
		try {
			for (const player of [game.white, game.black]) {
				if (undefined !== player && null !== player) {
					this.socketGateway
						.toUser(player.uuid)
						.emit('live-game:changed', this.present(game, player.uuid));
				}
			}
		} catch (error) {
			Logger.warn(
				`Could not announce game ${game.uuid}: ${String(error)}`,
				LiveGameRefereeService.name,
			);
		}
	}

	private watchDeadline(game: Game): void {
		const { uuid } = game;
		const deadlineMs = deadlineOf(game);

		clearTimeout(this.deadlines.get(uuid));
		this.deadlines.delete(uuid);

		if (undefined === deadlineMs) {
			return;
		}

		const deadline = setTimeout(
			() => {
				this.deadlines.delete(uuid);
				this.settle({ uuid }).catch((error: unknown) => {
					Logger.error(
						`Could not settle game ${uuid} on time: ${String(error)}`,
						LiveGameRefereeService.name,
					);
				});
			},
			Math.max(0, deadlineMs - elapsedNow(game)) + DEADLINE_MARGIN_MS,
		);

		this.deadlines.set(uuid, deadline);
	}
}

function decide(game: Game, change: LiveGameChange | undefined): LiveGameDecision {
	const nowMs = elapsedNow(game);
	const hasLapsed = lapseVariant(game, nowMs);
	const outcome = outcomeOf(game, change, nowMs);

	return { outcome, isNews: hasLapsed || 'changed' === outcome || 'flagged' === outcome };
}

function outcomeOf(game: Game, change: LiveGameChange | undefined, nowMs: number): LiveGameOutcome {
	if (hasFlagFallen(game, nowMs)) {
		dropFlag(game, nowMs);

		return 'flagged';
	}

	if (undefined === change) {
		return 'unchanged';
	}

	return 'playing' === game.status ? change(game, nowMs) : 'over';
}
