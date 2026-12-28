import { PLAYED_GAME_KINDS } from '@chesspecker/api-definitions';
import type { GameDetail } from '@chesspecker/api-definitions';
import { ChessFen, ChessRecord, PieceColor } from '@chesspecker/chess';

import {
	GameResult,
	GameTermination,
	MatchPhase,
	MatchSnapshot,
	StoredGameKind,
} from '@app/definition/match.type';
import { DEFAULT_ELO } from '@app/page/play/store/match-state';
import { GameOutcome, GameRow } from '@app/repository/definition/game-schema.interface';
import { boardSeedOf } from '@app/util/board-seed';

type DetailContent = Pick<
	GameDetail,
	'uuid' | 'createdAt' | 'startFen' | 'record' | 'termination' | 'opponentModel' | 'stockfishElo'
> &
	Partial<Pick<GameDetail, 'kind'>>;

type SeededGame = Pick<GameRow, 'record'> & {
	readonly kind?: GameDetail['kind'];
	readonly createdAt: Date | string;
};

type MatchEnding = Exclude<MatchPhase, 'playing'>;

export interface GameIdentity {
	readonly uuid: string;
	readonly kind: StoredGameKind;
	readonly createdAt: Date;
	readonly updatedAt: Date;
}

const TERMINATION: Readonly<Record<MatchEnding, GameTermination>> = {
	checkmate: 'checkmate',
	stalemate: 'stalemate',
	'insufficient-material': 'insufficient-material',
	'fifty-move': 'fifty-move',
	'threefold-repetition': 'threefold-repetition',
	resigned: 'resignation',
	agreed: 'agreement',
	timeout: 'timeout',
	abandoned: 'abandonment',
};

const ENDING: Readonly<Record<GameTermination, MatchEnding>> = {
	checkmate: 'checkmate',
	stalemate: 'stalemate',
	'insufficient-material': 'insufficient-material',
	'fifty-move': 'fifty-move',
	'threefold-repetition': 'threefold-repetition',
	resignation: 'resigned',
	agreement: 'agreed',
	timeout: 'timeout',
	abandonment: 'abandoned',
};

const PLAYING: GameOutcome = { status: 'playing', result: null, termination: null };

export function gameOf(snapshot: MatchSnapshot, identity: GameIdentity): GameRow {
	return {
		...identity,
		...outcomeOf(snapshot, identity.kind),
		startFen: snapshot.startFen,
		record: snapshot.record,
		...(PLAYED_GAME_KINDS.includes(identity.kind) ? { explorations: snapshot.explorations } : {}),
		playerColor: snapshot.playerColor,
		orientation: snapshot.orientation,
		showAnalysis: snapshot.showAnalysis,
		opponentModel: snapshot.opponentModel,
		stockfishElo: snapshot.stockfishElo,
	};
}

export function snapshotOfGame(game: GameRow): MatchSnapshot {
	return {
		uuid: game.uuid,
		startFen: game.startFen,
		record: game.record,
		explorations: game.explorations ?? [],
		playerColor: game.playerColor,
		opponentModel: game.opponentModel ?? 'legacy',
		stockfishElo: game.stockfishElo ?? DEFAULT_ELO,
		showAnalysis: game.showAnalysis,
		orientation: game.orientation,
		status: endingOf(game),
		boardSeed: seedOf(game),
	};
}

export function snapshotOfDetail(
	game: DetailContent,
	playerColor: PieceColor = 'white',
): MatchSnapshot {
	return {
		uuid: game.uuid,
		startFen: game.startFen,
		record: game.record,
		explorations: [],
		playerColor,
		opponentModel: game.opponentModel ?? 'legacy',
		stockfishElo: game.stockfishElo ?? DEFAULT_ELO,
		showAnalysis: undefined,
		orientation: playerColor,
		status: endingOf(game),
		boardSeed: seedOf(game),
	};
}

function seedOf({ kind, createdAt, record }: SeededGame): number {
	return boardSeedOf(new Date(createdAt).getTime(), ...('imported' === kind ? record : []));
}

function endingOf(game: Pick<GameRow, 'termination'>): MatchPhase {
	return null === game.termination ? 'playing' : ENDING[game.termination];
}

export function outcomeOf(snapshot: MatchSnapshot, kind: StoredGameKind): GameOutcome {
	const { status } = snapshot;

	if ('playing' === status) {
		return PLAYING;
	}

	const termination = TERMINATION[status];

	return { status: 'over', result: resultOf(snapshot, kind, termination), termination };
}

function resultOf(
	snapshot: MatchSnapshot,
	kind: StoredGameKind,
	termination: GameTermination,
): GameResult {
	switch (termination) {
		case 'checkmate':
		case 'timeout':
		case 'abandonment':
			return winnerIs(opposite(sideToMove(snapshot)));
		case 'resignation':
			return winnerIs(opposite('local' === kind ? sideToMove(snapshot) : snapshot.playerColor));
		default:
			return '1/2-1/2';
	}
}

function sideToMove(snapshot: MatchSnapshot): PieceColor {
	const { turn } = ChessFen.parse(snapshot.startFen);

	return 0 === ChessRecord.plies(snapshot.record) % 2 ? turn : opposite(turn);
}

function opposite(color: PieceColor): PieceColor {
	return 'white' === color ? 'black' : 'white';
}

function winnerIs(color: PieceColor): GameResult {
	return 'white' === color ? '1-0' : '0-1';
}
