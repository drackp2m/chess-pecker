import { ChessFen, PieceColor } from '@chesspecker/chess';

import { GameKind, MatchOpponentModel } from '@app/definition/match.type';
import type { StockfishElo } from '@app/page/play/service/stockfish-opponent.service';
import { gameOf } from '@app/page/play/store/match-game';
import { DEFAULT_ELO, lineStatus, normalizeElo } from '@app/page/play/store/match-state';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { StartPosition } from '@app/use-case/get-start-position.use-case';

export interface GameSetup {
	readonly kind: GameKind;
	readonly opponentModel: MatchOpponentModel;
	readonly stockfishElo: StockfishElo;
	readonly showAnalysis: boolean | undefined;
	readonly playerColor: PieceColor;
	readonly fen: string;
}

export interface GameBirth {
	readonly uuid: string;
	readonly at: Date;
	readonly startPositionUuid?: string;
}

export function setupAfter(latest: GameRow | undefined): GameSetup {
	return {
		kind: 'local' === latest?.kind ? 'local' : 'engine',
		opponentModel: latest?.opponentModel ?? 'legacy',
		stockfishElo: normalizeElo(latest?.stockfishElo ?? DEFAULT_ELO),
		showAnalysis: latest?.showAnalysis,
		playerColor: 'white',
		fen: '',
	};
}

export function isReadableFen(fen: string): boolean {
	const trimmed = fen.trim();

	return '' === trimmed || ChessFen.isValid(trimmed);
}

export function isOverFen(fen: string): boolean {
	const trimmed = fen.trim();

	return '' !== trimmed && 'playing' !== lineStatus([ChessFen.parse(trimmed)]);
}

export function startLinkOf(
	start: StartPosition | undefined,
	fen: string,
): StartPosition | undefined {
	const trimmed = fen.trim();
	const isSame =
		ChessFen.isValid(trimmed) && start?.fen === ChessFen.serialize(ChessFen.parse(trimmed));

	return isSame ? start : undefined;
}

export function gameOfSetup(setup: GameSetup, birth: GameBirth): GameRow | undefined {
	if (!isReadableFen(setup.fen)) {
		return undefined;
	}

	const fen = setup.fen.trim();
	const start = '' === fen ? ChessFen.initial() : ChessFen.parse(fen);
	const playerColor = 'local' === setup.kind ? 'white' : setup.playerColor;
	const { uuid, at, startPositionUuid } = birth;
	const game = gameOf(
		{
			uuid,
			startFen: ChessFen.serialize(start),
			record: [],
			explorations: [],
			playerColor,
			opponentModel: setup.opponentModel,
			stockfishElo: setup.stockfishElo,
			showAnalysis: setup.showAnalysis,
			orientation: playerColor,
			status: lineStatus([start]),
		},
		{ uuid, kind: setup.kind, createdAt: at, updatedAt: at },
	);

	return undefined === startPositionUuid ? game : { ...game, startPositionUuid };
}
