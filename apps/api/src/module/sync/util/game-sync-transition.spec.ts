import { gameSyncTransition } from '@chesspecker/api-definitions';
import type { GameEvent, GameSyncVersion } from '@chesspecker/api-definitions';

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
