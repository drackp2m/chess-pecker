import type { GameContent, GameKind } from '@chesspecker/api-definitions';
import { ChessFen, ChessPgnWriter, ChessRecord } from '@chesspecker/chess';
import type { ChessEvent, ChessMoveRecord, PgnHeaders, PgnResult } from '@chesspecker/chess';

const SITE = 'Chess Pecker';

export interface ExportedGame extends Pick<
	GameContent,
	'startFen' | 'record' | 'result' | 'headers'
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

		return this.write(game, 'replay' === replay.kind ? replay.moves : [], game.result ?? '*');
	}

	static until(game: ExportedGame, { at, moves }: ExportCut): string | undefined {
		const events: ChessEvent[] = [...ChessRecord.cut(game.record, at), ...moves];
		const replay = ChessRecord.replay(game.startFen, events);

		return 'failure' === replay.kind
			? undefined
			: this.write(game, replay.moves.slice(0, replay.cursor), '*');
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
		moves: readonly ChessMoveRecord[],
		result: PgnResult,
	): string {
		return ChessPgnWriter.write({
			headers: this.headersOf(game),
			startFen: game.startFen,
			moves,
			result,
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
