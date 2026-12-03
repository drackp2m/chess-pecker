import type { PushGameNodeParsed } from '@chesspecker/api-definitions';

import { BORN, CLOSED, PlainNode, uuid } from './training-tree.fixture';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FOOLS_MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];

export function gameNode(
	overrides: Partial<PlainNode<PushGameNodeParsed>> = {},
): PlainNode<PushGameNodeParsed> {
	return {
		clientRef: uuid(),
		createdAt: BORN,
		updatedAt: CLOSED,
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
	overrides: Partial<PlainNode<PushGameNodeParsed>> = {},
): PlainNode<PushGameNodeParsed> {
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
