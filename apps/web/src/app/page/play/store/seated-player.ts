import { gameClockAt, plyClocks } from '@chesspecker/api-definitions';
import type { LiveGame, PresenceState, UserSummary } from '@chesspecker/api-definitions';
import { ChessRecord } from '@chesspecker/chess';
import type { PieceColor } from '@chesspecker/chess';

import { clockedGameOf } from '@app/page/play/store/live-undo';
import { GameTiming, OpenedGame } from '@app/use-case/open-game.use-case';
import { hasClock } from '@app/util/has-clock';

export type ClockReading = 'live' | 'still' | 'took';

export interface PlayerTime {
	readonly reading: ClockReading;
	readonly ms: number | undefined;
}

export interface SeatedPlayer {
	readonly name: string;
	readonly user: UserSummary | undefined;
	readonly time: PlayerTime;
	readonly isRunning: boolean;
	readonly presence: PresenceState;
}

export type StillGame = Pick<
	LiveGame,
	'timeControl' | 'startFen' | 'record' | 'elapsedMs' | 'nowMs' | 'status'
>;

export function timingOf(opened: OpenedGame): GameTiming | undefined {
	const { elapsedMs, termination } = opened.game;
	const timing = 'seen' === opened.kind ? opened.timing : undefined;

	if (undefined !== timing || undefined === elapsedMs) {
		return timing;
	}

	return { elapsedMs, nowMs: 'timeout' === termination ? Infinity : (elapsedMs.at(-1) ?? 0) };
}

export function stillGameOf(opened: OpenedGame): StillGame | undefined {
	const timing = timingOf(opened);

	if (undefined === timing) {
		return undefined;
	}

	const { timeControl, startFen, record, status } = opened.game;

	return { timeControl: timeControl ?? '', startFen, record, status, ...timing };
}

export function stillTime(game: StillGame, color: PieceColor, ply: number): PlayerTime {
	const clocked = clockedGameOf(game);
	const shown = plyClocks(clocked)[ply];

	if (!hasClock(game.timeControl)) {
		return { reading: 'took', ms: shown?.tookMs[color] };
	}

	const isEnd = 'over' === game.status && ply === ChessRecord.plies(game.record);
	const left = isEnd ? gameClockAt(clocked, game.nowMs) : shown?.left;

	return { reading: 'still', ms: left?.[color] };
}
