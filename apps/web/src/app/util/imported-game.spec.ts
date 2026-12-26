import { ChessPgn, PgnGame } from '@chesspecker/chess';
import { describe, expect, it } from 'vitest';

import { HeaderFallbacks } from '@app/definition/game-import.type';
import { GAME_CREATED, INITIAL_FEN } from '@app/testing/game.harness';
import { importedGameRow } from '@app/util/imported-game';

const BIRTH = { uuid: 'game-9', at: GAME_CREATED, importKey: 'key-9' };

function rowOf(pgn: string, fallbacks: HeaderFallbacks = {}) {
	return importedGameRow(ChessPgn.read(pgn)[0] as PgnGame, fallbacks, BIRTH);
}

describe('importedGameRow', () => {
	it('leaves out the names it does not know', () => {
		const row = rowOf('[White "?"]\n1. e4 *');

		expect(row).not.toHaveProperty('whiteLabel');
		expect(row).not.toHaveProperty('blackLabel');
	});

	it('has no result when the file gives none', () => {
		expect(rowOf('1. e4 *')).toMatchObject({ status: 'playing', result: null, termination: null });
	});

	it('takes the result of the file without saying how it ended', () => {
		expect(rowOf('1. e4 e5 1/2-1/2')).toMatchObject({
			status: 'over',
			result: '1/2-1/2',
			termination: null,
		});
	});

	it('believes the checkmate on the board over the result of the file', () => {
		expect(rowOf('1. f3 e5 2. g4 Qh4# 1-0')).toMatchObject({
			status: 'over',
			result: '0-1',
			termination: 'checkmate',
		});
	});

	it('cuts what the server would refuse for being too long', () => {
		const row = rowOf(`[White "${'a'.repeat(1_500)}"]\n[${'N'.repeat(101)} "x"]\n1. e4 *`);

		expect(row.whiteLabel).toHaveLength(200);
		expect(row.headers?.['White']).toHaveLength(1_000);
		expect(Object.keys(row.headers ?? {})).toEqual(['White']);
	});

	it('stores the header chosen in place of a missing one, and keeps the original too', () => {
		const row = rowOf('[UTCDate "2024.03.09"]\n[Visitor "Bea"]\n1. e4 *', {
			Date: 'UTCDate',
			Black: 'Visitor',
		});

		expect(row.blackLabel).toBe('Bea');
		expect(row.headers).toEqual({
			UTCDate: '2024.03.09',
			Visitor: 'Bea',
			Date: '2024.03.09',
			Black: 'Bea',
		});
	});

	it('keeps the time of each move', () => {
		const row = rowOf('[TimeControl "60+0"]\n1. e4 {[%clk 0:00:58]} e5 {[%clk 0:00:57]} *');

		expect(row).toMatchObject({ timeControl: '60', elapsedMs: [2_000, 5_000] });
	});

	it('waits to go up as a game nobody here played', () => {
		expect(rowOf('[White "Ana"]\n[Black "Bea"]\n1. e4 e5 1-0')).toMatchObject({
			uuid: 'game-9',
			clientRef: 'game-9',
			kind: 'imported',
			startFen: INITIAL_FEN,
			record: ['e2e4', 'e7e5'],
			whiteLabel: 'Ana',
			blackLabel: 'Bea',
			importKey: 'key-9',
			createdAt: GAME_CREATED,
			updatedAt: GAME_CREATED,
			pendingSince: GAME_CREATED,
		});
	});
});
