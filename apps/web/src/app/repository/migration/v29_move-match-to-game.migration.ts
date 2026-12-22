import {
	ChessBoard,
	ChessFen,
	ChessMoveGenerator,
	ChessNotation,
	ChessPosition,
} from '@chesspecker/chess';
import { IDBPDatabase } from 'idb';

import { GameResult, GameTermination } from '@app/definition/match.type';
import { AppSchema, AppSchemaV28 } from '@app/repository/definition/app-schema.interface';
import { GameOutcome, GameRow } from '@app/repository/definition/game-schema.interface';
import { CURRENT_MATCH, MatchRow } from '@app/repository/definition/match-schema.interface';
import { Migration } from '@app/repository/definition/migration.interface';

type Color = MatchRow['playerColor'];

type MatchEnding = Exclude<MatchRow['status'], 'idle' | 'playing' | 'draw'>;

const TERMINATION: Readonly<Record<MatchEnding, GameTermination>> = {
	checkmate: 'checkmate',
	stalemate: 'stalemate',
	resigned: 'resignation',
	agreed: 'agreement',
};

export const moveMatchToGameMigration: Migration<AppSchemaV28> = {
	version: 29,
	kind: 'data',
	description: 'keep each game in a row of its own, starting with the one already begun',
	apply: async ({ database, transaction }) => {
		const games = (database as unknown as IDBPDatabase<AppSchema>).createObjectStore('game', {
			keyPath: 'uuid',
		});
		const match = await transaction.objectStore('match').get(CURRENT_MATCH);

		if (undefined !== match && 'idle' !== match.status) {
			await games.put(toGame(match));
		}

		database.deleteObjectStore('match');
	},
};

function toGame(match: MatchRow): GameRow {
	return {
		...toOutcome(match),
		uuid: crypto.randomUUID(),
		kind: 'engine',
		startFen: match.startFen,
		record: match.moves,
		playerColor: match.playerColor,
		orientation: match.orientation,
		showAnalysis: match.showAnalysis,
		opponentModel: match.opponentModel,
		stockfishElo: match.stockfishElo,
		createdAt: match.updatedAt,
		updatedAt: match.updatedAt,
	};
}

function toOutcome(match: MatchRow): GameOutcome {
	const termination = toTermination(match);

	if (undefined === termination) {
		return { status: 'playing', result: null, termination: null };
	}

	return { status: 'over', result: toResult(match, termination), termination };
}

function toTermination(match: MatchRow): GameTermination | undefined {
	switch (match.status) {
		case 'idle':
		case 'playing':
			return undefined;
		case 'draw':
			return drawnBy(match);
		default:
			return TERMINATION[match.status];
	}
}

function drawnBy(match: MatchRow): GameTermination | undefined {
	const positions = replay(match);
	const last = positions.at(-1);

	return undefined === last
		? undefined
		: ChessMoveGenerator.drawReason(last, positions.slice(0, -1));
}

function replay(match: MatchRow): ChessPosition[] {
	let position = ChessFen.isValid(match.startFen)
		? ChessFen.parse(match.startFen)
		: ChessFen.initial();
	const positions = [position];

	for (const notation of match.moves) {
		const move = ChessNotation.parse(position, notation);

		if (undefined === move) {
			break;
		}

		position = ChessBoard.apply(position, move);
		positions.push(position);
	}

	return positions;
}

function toResult(match: MatchRow, termination: GameTermination): GameResult {
	switch (termination) {
		case 'checkmate':
			return winnerIs(opposite(sideToMove(match)));
		case 'resignation':
			return winnerIs(opposite(match.playerColor));
		default:
			return '1/2-1/2';
	}
}

function sideToMove(match: MatchRow): Color {
	const startTurn: Color = 'b' === match.startFen.split(' ')[1] ? 'black' : 'white';

	return 0 === match.moves.length % 2 ? startTurn : opposite(startTurn);
}

function opposite(color: Color): Color {
	return 'white' === color ? 'black' : 'white';
}

function winnerIs(color: Color): GameResult {
	return 'white' === color ? '1-0' : '0-1';
}
