import { clockAtPly, gameClockAt, parseTimeControl } from '@chesspecker/api-definitions';
import type { LiveGame, PresenceState, UserSummary } from '@chesspecker/api-definitions';
import { ChessRecord } from '@chesspecker/chess';
import type { PieceColor } from '@chesspecker/chess';

import { clockedGameOf } from '@app/page/play/store/live-undo';
import { OpenedGame } from '@app/use-case/open-game.use-case';

export type ClockReading = 'live' | 'still' | 'took';

export interface PlayerTime {
	readonly reading: ClockReading;
	readonly ms: number | undefined;
}

export interface SeatedPlayer {
	readonly user: UserSummary;
	readonly time: PlayerTime;
	readonly isRunning: boolean;
	readonly presence: PresenceState;
}

export type StillGame = Pick<
	LiveGame,
	'timeControl' | 'startFen' | 'record' | 'elapsedMs' | 'nowMs' | 'status'
>;

export function stillGameOf(opened: OpenedGame): StillGame | undefined {
	if ('seen' !== opened.kind || undefined === opened.timing) {
		return undefined;
	}

	const { timeControl, startFen, record, status } = opened.game;

	return { timeControl: timeControl ?? '', startFen, record, status, ...opened.timing };
}

export function stillTime(game: StillGame, color: PieceColor, ply: number): PlayerTime {
	const clocked = clockedGameOf(game);
	const shown = clockAtPly(clocked, ply);

	if ('move' === parseTimeControl(game.timeControl)?.kind) {
		return { reading: 'took', ms: shown?.tookMs[color] };
	}

	const isEnd = 'over' === game.status && ply === ChessRecord.plies(game.record);
	const left = isEnd ? gameClockAt(clocked, game.nowMs) : shown?.left;

	return { reading: 'still', ms: left?.[color] };
}
