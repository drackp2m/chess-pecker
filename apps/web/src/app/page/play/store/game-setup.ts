import { PieceColor } from '@app/definition/chess.type';
import { GameKind, MatchOpponentModel } from '@app/definition/match.type';
import type { StockfishElo } from '@app/page/play/service/stockfish-opponent.service';
import { gameOf } from '@app/page/play/store/match-game';
import { DEFAULT_ELO, lineStatus, normalizeElo } from '@app/page/play/store/match-state';
import { GameRow } from '@app/repository/definition/game-schema.interface';
import { ChessFen } from '@app/util/chess/chess-fen';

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
}

export function setupAfter(latest: GameRow | undefined): GameSetup {
	return {
		kind: latest?.kind ?? 'engine',
		opponentModel: latest?.opponentModel ?? 'legacy',
		stockfishElo: undefined === latest ? DEFAULT_ELO : normalizeElo(latest.stockfishElo),
		showAnalysis: latest?.showAnalysis,
		playerColor: 'white',
		fen: '',
	};
}

export function isReadableFen(fen: string): boolean {
	const trimmed = fen.trim();

	return '' === trimmed || ChessFen.isValid(trimmed);
}

export function gameOfSetup(setup: GameSetup, birth: GameBirth): GameRow | undefined {
	if (!isReadableFen(setup.fen)) {
		return undefined;
	}

	const fen = setup.fen.trim();
	const start = '' === fen ? ChessFen.initial() : ChessFen.parse(fen);
	const playerColor = 'local' === setup.kind ? 'white' : setup.playerColor;

	return gameOf(
		{
			uuid: birth.uuid,
			startFen: ChessFen.serialize(start),
			moves: [],
			playerColor,
			opponentModel: setup.opponentModel,
			stockfishElo: setup.stockfishElo,
			showAnalysis: setup.showAnalysis,
			orientation: playerColor,
			status: lineStatus([start]),
		},
		{ uuid: birth.uuid, kind: setup.kind, createdAt: birth.at, updatedAt: birth.at },
	);
}
