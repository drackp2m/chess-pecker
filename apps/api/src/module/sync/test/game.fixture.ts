import type { PushGameNodeParsed, PushPositionNodeParsed } from '@chesspecker/api-definitions';

import { BORN, CLOSED, uuid } from './training-tree.fixture';

export type WireNode<T> = {
	[K in keyof T]: Exclude<T[K], undefined> extends Date ? string : T[K];
};

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

export const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';

export const AFTER_E4_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2';

export const AFTER_E4_C5 = 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2';

export function gameNode(
	overrides: Partial<WireNode<PushGameNodeParsed>> = {},
): WireNode<PushGameNodeParsed> {
	return {
		clientRef: uuid(),
		createdAt: BORN.toISOString(),
		updatedAt: CLOSED.toISOString(),
		kind: 'engine',
		playerColor: 'white',
		startFen: START_FEN,
		record: ['e2e4', 'e7e5'],
		moves: ['e2e4', 'e7e5'],
		status: 'playing',
		result: null,
		termination: null,
		opponentModel: 'stockfish',
		stockfishElo: 1500,
		...overrides,
	};
}

export function importedNode(
	overrides: Partial<WireNode<PushGameNodeParsed>> = {},
): WireNode<PushGameNodeParsed> {
	const { record: _record, opponentModel: _model, stockfishElo: _elo, ...game } = gameNode();

	return {
		...game,
		kind: 'imported',
		playerColor: null,
		whiteLabel: 'Ada',
		blackLabel: 'Bob',
		moves: ['e2e4', 'e7e5', 'g1f3'],
		status: 'over',
		result: '1-0',
		termination: null,
		headers: { Event: 'Casual', White: 'Ada', Black: 'Bob' },
		importKey: uuid(),
		...overrides,
	};
}

export function positionNode(
	overrides: Partial<WireNode<PushPositionNodeParsed>> = {},
): WireNode<PushPositionNodeParsed> {
	return {
		clientRef: uuid(),
		createdAt: BORN.toISOString(),
		updatedAt: CLOSED.toISOString(),
		fen: AFTER_E4_E5,
		visibility: null,
		...overrides,
	};
}
