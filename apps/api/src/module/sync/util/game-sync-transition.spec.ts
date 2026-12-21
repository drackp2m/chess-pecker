import { gameSyncTransition } from '@chesspecker/api-definitions';
import type { GameEvent, GameExploration, GameSyncVersion } from '@chesspecker/api-definitions';

const OPENING: readonly GameEvent[] = ['e2e4', 'e7e5', 'g1f3'];

function playing(record: readonly GameEvent[]): GameSyncVersion {
	return { record, moves: [], result: null, termination: null };
}

function resigned(record: readonly GameEvent[]): GameSyncVersion {
	return { record, moves: [], result: '0-1', termination: 'resignation' };
}

function agreed(record: readonly GameEvent[]): GameSyncVersion {
	return { record, moves: [], result: '1/2-1/2', termination: 'agreement' };
}

function checkmated(record: readonly GameEvent[]): GameSyncVersion {
	return { record, moves: [], result: '0-1', termination: 'checkmate' };
}

function explored(...explorations: readonly GameExploration[]): GameSyncVersion {
	return { ...playing(OPENING), explorations };
}

describe('gameSyncTransition', () => {
	it('clashes when the two records part ways', () => {
		expect(gameSyncTransition(playing(['e2e4', 'e7e5']), playing(['e2e4', 'c7c5']))).toBe('clash');
	});

	it('clashes when a longer record arrives for a game ended by a player', () => {
		expect(gameSyncTransition(resigned(['e2e4']), playing(['e2e4', 'e7e5']))).toBe('clash');
	});

	it('clashes when a player ended a game whose record the server already has longer', () => {
		expect(gameSyncTransition(playing(['e2e4', 'e7e5']), resigned(['e2e4']))).toBe('clash');
	});

	it('moves forward when the record grows', () => {
		expect(gameSyncTransition(playing(['e2e4']), playing(['e2e4', 'e7e5']))).toBe('forward');
	});

	it('moves forward when a take-back is written after a finish the rules gave', () => {
		expect(
			gameSyncTransition(
				checkmated(['f2f3', 'e7e5', 'g2g4', 'd8h4']),
				playing(['f2f3', 'e7e5', 'g2g4', 'd8h4', -1, 'b8c6']),
			),
		).toBe('forward');
	});

	it('stays when the record that arrives is behind the stored one', () => {
		expect(gameSyncTransition(playing(['e2e4', 'e7e5']), playing(['e2e4']))).toBe('still');
	});

	describe('with steps that add up as they are written', () => {
		it('moves forward when the last step goes further the same way', () => {
			expect(gameSyncTransition(playing([...OPENING, -2]), playing([...OPENING, -3]))).toBe(
				'forward',
			);
		});

		it('moves forward when a move follows a step that went further', () => {
			expect(gameSyncTransition(playing([...OPENING, -1]), playing([...OPENING, -2, 'c7c5']))).toBe(
				'forward',
			);
		});

		it('stays when the step that arrives is where the stored one passed', () => {
			expect(gameSyncTransition(playing([...OPENING, -3]), playing([...OPENING, -2]))).toBe(
				'still',
			);
		});

		it('clashes when one side stepped back further and the other turned forward', () => {
			expect(gameSyncTransition(playing([...OPENING, -2, 1]), playing([...OPENING, -3]))).toBe(
				'clash',
			);
		});

		it('clashes when a move was played before the step went as far as the stored one', () => {
			expect(gameSyncTransition(playing([...OPENING, -2]), playing([...OPENING, -1, 'f1c4']))).toBe(
				'clash',
			);
		});
	});

	describe('with explorations', () => {
		it('moves forward when one more is opened', () => {
			expect(
				gameSyncTransition(
					explored({ at: 2, events: ['g1f3'] }),
					explored({ at: 2, events: ['g1f3'] }, { at: 2, events: [] }),
				),
			).toBe('forward');
		});

		it('moves forward when the last one goes on, a longer step included', () => {
			expect(
				gameSyncTransition(
					explored({ at: 2, events: ['g1f3', 'b8c6', -1] }),
					explored({ at: 2, events: ['g1f3', 'b8c6', -2, 'f1c4'] }),
				),
			).toBe('forward');
		});

		it('stays when it arrives without the last one', () => {
			expect(
				gameSyncTransition(
					explored({ at: 2, events: ['g1f3', 'b8c6'] }, { at: 3, events: ['b8c6'] }),
					explored({ at: 2, events: ['g1f3', 'b8c6'] }),
				),
			).toBe('still');
		});

		it('clashes when one closed by a later one goes on', () => {
			expect(
				gameSyncTransition(
					explored({ at: 2, events: ['g1f3'] }, { at: 3, events: [] }),
					explored({ at: 2, events: ['g1f3', 'b8c6'] }, { at: 3, events: [] }),
				),
			).toBe('clash');
		});

		it('clashes when the same one opens somewhere else', () => {
			expect(
				gameSyncTransition(explored({ at: 2, events: [] }), explored({ at: 3, events: [] })),
			).toBe('clash');
		});

		it('clashes when one side explored and the other kept playing', () => {
			expect(
				gameSyncTransition(
					{ ...playing([...OPENING, 'b8c6']), explorations: [] },
					explored({ at: 3, events: ['d7d6'] }),
				),
			).toBe('clash');
		});

		it('clashes when one more arrives for a game ended by a player', () => {
			expect(
				gameSyncTransition(
					{ ...resigned(OPENING), explorations: [] },
					explored({ at: 3, events: ['d7d6'] }),
				),
			).toBe('clash');
		});
	});

	it('reads the moves when there is no record', () => {
		const stored: GameSyncVersion = {
			moves: ['e2e4'],
			result: '1-0',
			termination: null,
		};

		expect(gameSyncTransition(stored, { ...stored, moves: ['d2d4'] })).toBe('clash');
		expect(gameSyncTransition(stored, stored)).toBe('still');
	});

	describe('with the same record', () => {
		it('stays when both end the same way', () => {
			expect(gameSyncTransition(resigned(['e2e4']), resigned(['e2e4']))).toBe('still');
		});

		it('moves forward when a player ends a game still being played', () => {
			expect(gameSyncTransition(playing(['e2e4']), agreed(['e2e4']))).toBe('forward');
		});

		it('stays when a game ended by a player comes back still being played', () => {
			expect(gameSyncTransition(agreed(['e2e4']), playing(['e2e4']))).toBe('still');
		});

		it('clashes when the players ended it in two different ways', () => {
			expect(gameSyncTransition(resigned(['e2e4']), agreed(['e2e4']))).toBe('clash');
		});
	});
});
