import type {
	GameDetail,
	LabelRef,
	LineageLink,
	PositionDetail,
	PositionLineageLink,
} from '@chesspecker/api-definitions';
import { ChessRecord } from '@chesspecker/chess';

import {
	GameView,
	LineageStep,
	PlayerView,
	PositionView,
	SelfRef,
} from '@app/definition/lineage.type';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { PositionRow } from '@app/repository/definition/position-schema.interface';

type GameEngine = Pick<GameView, 'opponentModel' | 'stockfishElo'>;

type PositionSource = Pick<PositionLineageLink, 'sourceAt' | 'sourceMoves'>;

const SELF: SelfRef = { kind: 'self' };

export abstract class LineageMapper {
	static ofGameRow(row: GameRow): GameView {
		return {
			entity: 'game',
			uuid: row.uuid,
			createdAt: row.createdAt,
			kind: row.kind,
			white: playerOf(row, 'white'),
			black: playerOf(row, 'black'),
			status: row.status,
			result: row.result,
			moveCount: ChessRecord.plies(row.record),
			...engineOf(row),
		};
	}

	static ofGameDetail(game: GameDetail): GameView {
		return {
			entity: 'game',
			uuid: game.uuid,
			createdAt: new Date(game.createdAt),
			kind: game.kind,
			white: game.white,
			black: game.black,
			status: game.status,
			result: game.result,
			moveCount: ChessRecord.plies(game.record),
			...engineOf(game),
		};
	}

	static ofPositionRow(row: PositionRow): PositionView {
		return {
			entity: 'position',
			uuid: row.uuid,
			createdAt: row.createdAt,
			...(undefined === row.title ? {} : { title: row.title }),
			fen: row.fen,
			owner: SELF,
			...sourceOf(row),
		};
	}

	static ofPositionDetail(position: PositionDetail, source: PositionSource = {}): PositionView {
		return {
			entity: 'position',
			uuid: position.uuid,
			createdAt: new Date(position.createdAt),
			...(undefined === position.title ? {} : { title: position.title }),
			fen: position.fen,
			owner: position.owner,
			...sourceOf(source),
		};
	}

	static ofLink(link: LineageLink, via: string): LineageStep {
		return 'game' === link.entity
			? { ...this.ofGameDetail(link.game), via }
			: { ...this.ofPositionDetail(link.position, link), via };
	}
}

function playerOf(row: GameRow, color: 'white' | 'black'): PlayerView {
	if ('imported' !== row.kind && color === row.playerColor) {
		return SELF;
	}

	const label = 'white' === color ? row.whiteLabel : row.blackLabel;

	return { kind: 'label', label: label ?? null } satisfies LabelRef;
}

function engineOf(source: GameEngine): GameEngine {
	return {
		...(undefined === source.opponentModel ? {} : { opponentModel: source.opponentModel }),
		...(undefined === source.stockfishElo ? {} : { stockfishElo: source.stockfishElo }),
	};
}

function sourceOf(source: PositionSource): Pick<PositionView, 'isLinked' | 'isExplored'> {
	return {
		isLinked: undefined !== source.sourceAt,
		isExplored: 0 < (source.sourceMoves?.length ?? 0),
	};
}
