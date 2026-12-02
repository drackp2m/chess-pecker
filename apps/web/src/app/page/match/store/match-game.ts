import { PieceColor } from '@app/definition/chess.type';
import {
	GameKind,
	GameResult,
	GameTermination,
	MatchPhase,
	MatchSnapshot,
} from '@app/definition/match.type';
import { GameOutcome, GameRow } from '@app/repository/definition/game-schema.interface';
import { ChessFen } from '@app/util/chess/chess-fen';

type MatchEnding = Exclude<MatchPhase, 'idle' | 'playing'>;

export interface GameIdentity {
	readonly uuid: string;
	readonly kind: GameKind;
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
};

const ENDING: Readonly<Record<GameTermination, MatchEnding>> = {
	checkmate: 'checkmate',
	stalemate: 'stalemate',
	'insufficient-material': 'insufficient-material',
	'fifty-move': 'fifty-move',
	'threefold-repetition': 'threefold-repetition',
	resignation: 'resigned',
	agreement: 'agreed',
};

const PLAYING: GameOutcome = { status: 'playing', result: null, termination: null };

export function gameOf(snapshot: MatchSnapshot, identity: GameIdentity): GameRow {
	return {
		...identity,
		...outcomeOf(snapshot, identity.kind),
		startFen: snapshot.startFen,
		moves: snapshot.moves,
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
		moves: game.moves,
		playerColor: game.playerColor,
		opponentModel: game.opponentModel,
		stockfishElo: game.stockfishElo,
		showAnalysis: game.showAnalysis,
		orientation: game.orientation,
		status: 'playing' === game.status ? 'playing' : ENDING[game.termination],
	};
}

function outcomeOf(snapshot: MatchSnapshot, kind: GameKind): GameOutcome {
	const { status } = snapshot;

	if ('idle' === status || 'playing' === status) {
		return PLAYING;
	}

	const termination = TERMINATION[status];

	return { status: 'over', result: resultOf(snapshot, kind, termination), termination };
}

function resultOf(
	snapshot: MatchSnapshot,
	kind: GameKind,
	termination: GameTermination,
): GameResult {
	switch (termination) {
		case 'checkmate':
			return winnerIs(opposite(sideToMove(snapshot)));
		case 'resignation':
			return winnerIs(opposite('local' === kind ? sideToMove(snapshot) : snapshot.playerColor));
		default:
			return '1/2-1/2';
	}
}

function sideToMove(snapshot: MatchSnapshot): PieceColor {
	const { turn } = ChessFen.parse(snapshot.startFen);

	return 0 === snapshot.moves.length % 2 ? turn : opposite(turn);
}

function opposite(color: PieceColor): PieceColor {
	return 'white' === color ? 'black' : 'white';
}

function winnerIs(color: PieceColor): GameResult {
	return 'white' === color ? '1-0' : '0-1';
}
