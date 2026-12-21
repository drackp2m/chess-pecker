import type { PushGameNode, SyncGame } from '@chesspecker/api-definitions';
import { PieceColor } from '@chesspecker/chess';

import { GameOutcome, GameRow } from '@app/repository/definition/game-schema.interface';

type GameExtras = Pick<
	GameRow,
	| 'record'
	| 'explorations'
	| 'opponentModel'
	| 'stockfishElo'
	| 'whiteLabel'
	| 'blackLabel'
	| 'clocks'
	| 'timeControl'
	| 'boardSeed'
	| 'headers'
	| 'importKey'
>;

export abstract class GameMapper {
	static toNode(row: GameRow, startPositionUuid?: string): PushGameNode {
		return {
			clientRef: row.clientRef ?? row.uuid,
			...(undefined === row.syncedAt ? {} : { uuid: row.uuid }),
			createdAt: row.createdAt.toISOString(),
			updatedAt: row.updatedAt.toISOString(),
			kind: row.kind,
			playerColor: 'imported' === row.kind ? null : row.playerColor,
			startFen: row.startFen,
			...(undefined === startPositionUuid ? {} : { startPositionUuid }),
			moves: row.moves,
			status: row.status,
			result: row.result,
			termination: row.termination,
			...extrasOf(row),
		};
	}

	static toRow(game: SyncGame, local?: GameRow): GameRow {
		const playerColor: PieceColor = game.playerColor ?? 'white';

		return {
			uuid: game.uuid,
			...(undefined === game.clientRef ? {} : { clientRef: game.clientRef }),
			kind: game.kind,
			startFen: game.startFen,
			...(undefined === game.startPositionUuid
				? {}
				: { startPositionUuid: game.startPositionUuid }),
			moves: game.moves,
			...outcomeOf(game),
			playerColor,
			orientation: local?.orientation ?? playerColor,
			showAnalysis: local?.showAnalysis,
			...extrasOf(game),
			createdAt: new Date(game.createdAt),
			updatedAt: new Date(game.updatedAt),
			syncedAt: new Date(game.receivedAt),
		};
	}
}

function outcomeOf(game: SyncGame): GameOutcome {
	if ('playing' === game.status || null === game.result) {
		return { status: 'playing', result: null, termination: null };
	}

	return { status: 'over', result: game.result, termination: game.termination };
}

function extrasOf(source: GameExtras): GameExtras {
	return {
		...(undefined === source.record ? {} : { record: source.record }),
		...(undefined === source.explorations ? {} : { explorations: source.explorations }),
		...(undefined === source.opponentModel ? {} : { opponentModel: source.opponentModel }),
		...(undefined === source.stockfishElo ? {} : { stockfishElo: source.stockfishElo }),
		...(undefined === source.whiteLabel ? {} : { whiteLabel: source.whiteLabel }),
		...(undefined === source.blackLabel ? {} : { blackLabel: source.blackLabel }),
		...(undefined === source.clocks ? {} : { clocks: source.clocks }),
		...(undefined === source.timeControl ? {} : { timeControl: source.timeControl }),
		...(undefined === source.boardSeed ? {} : { boardSeed: source.boardSeed }),
		...(undefined === source.headers ? {} : { headers: source.headers }),
		...(undefined === source.importKey ? {} : { importKey: source.importKey }),
	};
}
