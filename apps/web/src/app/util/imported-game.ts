import { ChessNotation } from '@chesspecker/chess';
import type { ChessMoveRecord, PgnGame, PgnHeaders, PgnResult } from '@chesspecker/chess';

import { HeaderFallbacks, KEY_HEADERS } from '@app/definition/game-import.type';
import { GameOutcome, GameRow } from '@app/repository/definition/game-schema.interface';
import { PgnClock } from '@app/util/pgn-clock';
import { PgnHeader } from '@app/util/pgn-header';

const MAX_LABEL = 200;

const MAX_HEADER_NAME = 100;

const MAX_HEADER_VALUE = 1_000;

export interface ImportBirth {
	readonly uuid: string;
	readonly at: Date;
	readonly importKey: string;
}

export function importedGameRow(
	game: PgnGame,
	fallbacks: HeaderFallbacks,
	birth: ImportBirth,
): GameRow {
	const white = PgnHeader.read(game.headers, 'White', fallbacks)?.slice(0, MAX_LABEL);
	const black = PgnHeader.read(game.headers, 'Black', fallbacks)?.slice(0, MAX_LABEL);

	const record = game.moves.map((move) => ChessNotation.describeLong(move));

	return {
		uuid: birth.uuid,
		clientRef: birth.uuid,
		kind: 'imported',
		startFen: game.startFen,
		record,
		...PgnClock.read(game, record),
		...outcomeOf(game.moves.at(-1), game.result),
		playerColor: 'white',
		orientation: 'white',
		showAnalysis: undefined,
		...(undefined === white ? {} : { whiteLabel: white }),
		...(undefined === black ? {} : { blackLabel: black }),
		headers: storedHeaders(game.headers, fallbacks),
		importKey: birth.importKey,
		createdAt: birth.at,
		updatedAt: birth.at,
		pendingSince: birth.at,
	};
}

function outcomeOf(last: ChessMoveRecord | undefined, result: PgnResult): GameOutcome {
	if (true === last?.san.endsWith('#')) {
		return {
			status: 'over',
			result: 'white' === last.color ? '1-0' : '0-1',
			termination: 'checkmate',
		};
	}

	return '*' === result
		? { status: 'playing', result: null, termination: null }
		: { status: 'over', result, termination: null };
}

function storedHeaders(headers: PgnHeaders, fallbacks: HeaderFallbacks): PgnHeaders {
	const filled = KEY_HEADERS.flatMap((header) => {
		const value = PgnHeader.read(headers, header, fallbacks);

		return undefined === value ? [] : [[header, value] as const];
	});

	return Object.fromEntries(
		[...Object.entries(headers), ...filled]
			.filter(([name]) => name.length <= MAX_HEADER_NAME)
			.map(([name, value]) => [name, value.slice(0, MAX_HEADER_VALUE)]),
	);
}
