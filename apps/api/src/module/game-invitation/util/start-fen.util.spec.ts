import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';

import { resolveStartFen } from './start-fen.util';

const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const MATED = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';

const ENDGAME = '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1';

describe('resolveStartFen', () => {
	it('refuses what is not a position', () => {
		expect(() => resolveStartFen('not a fen')).toThrow(PreconditionFailedException);
	});

	it('refuses a position where the game is already over', () => {
		expect(() => resolveStartFen(MATED)).toThrow(PreconditionFailedException);
	});

	it('starts from the usual position when there is none', () => {
		expect(resolveStartFen(undefined)).toBe(INITIAL);
	});

	it('keeps the position it is given', () => {
		expect(resolveStartFen(ENDGAME)).toBe(ENDGAME);
	});
});
