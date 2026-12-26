import type { GameContent, GameKind } from '@chesspecker/api-definitions';
import { ChessFen, ChessPgnWriter, ChessRecord } from '@chesspecker/chess';
import type { PgnDocument, PgnHeaders } from '@chesspecker/chess';

import { PgnClock } from '@app/util/pgn-clock';

const SITE = 'Chess Pecker';

export interface ExportedGame extends Pick<
	GameContent,
	'startFen' | 'record' | 'result' | 'headers' | 'timeControl' | 'elapsedMs'
> {
	readonly kind: GameKind;
	readonly playedAt: Date;
	readonly event: string;
	readonly white: string;
	readonly black: string;
}

export interface ExportCut {
	readonly at: number;
	readonly moves: readonly string[];
}

export abstract class PgnExport {
	static game(game: ExportedGame): string {
		const replay = ChessRecord.replay(game.startFen, game.record);

		const moves = 'replay' === replay.kind ? replay.moves : [];

		return this.write(game, {
			moves,
			times: PgnClock.write(game, moves),
			result: game.result ?? '*',
		});
	}

	static until(game: ExportedGame, { at, moves }: ExportCut): string | undefined {
		const record = ChessRecord.cut(game.record, at);
		const replay = ChessRecord.replay(game.startFen, [...record, ...moves]);

		if ('failure' === replay.kind) {
			return undefined;
		}

		const played = replay.moves.slice(0, replay.cursor - moves.length);
		const times = PgnClock.write({ ...game, record }, played);

		return this.write(game, {
			moves: replay.moves.slice(0, replay.cursor),
			times,
			result: '*',
		});
	}

	static position(fen: string, title?: string): string {
		return ChessPgnWriter.write({
			headers: { Site: SITE, ...(undefined === title ? {} : { Event: title }) },
			startFen: ChessFen.serialize(ChessFen.parse(fen)),
			moves: [],
			result: '*',
		});
	}

	private static write(
		game: ExportedGame,
		line: Pick<PgnDocument, 'moves' | 'times' | 'result'>,
	): string {
		return ChessPgnWriter.write({
			headers: this.headersOf(game),
			startFen: game.startFen,
			...line,
		});
	}

	private static headersOf(game: ExportedGame): PgnHeaders {
		const { white, black, headers = {} } = game;

		return 'imported' === game.kind
			? { White: white, Black: black, ...headers }
			: {
					Event: game.event,
					Site: SITE,
					Date: this.dateOf(game.playedAt),
					White: white,
					Black: black,
					...PgnClock.headersOf(game.timeControl),
				};
	}

	private static dateOf(date: Date): string {
		return [
			date.getFullYear().toString().padStart(4, '0'),
			(date.getMonth() + 1).toString().padStart(2, '0'),
			date.getDate().toString().padStart(2, '0'),
		].join('.');
	}
}
