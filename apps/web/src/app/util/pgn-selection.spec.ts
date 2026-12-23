import type { PgnHeaders, PgnOutline } from '@chesspecker/chess';
import { describe, expect, it } from 'vitest';

import { PgnSelection } from '@app/util/pgn-selection';

function outline(key: string, headers: PgnHeaders = {}): PgnOutline {
	return { headers, key, start: 0, end: 0 };
}

function dated(...days: readonly (string | undefined)[]): PgnOutline[] {
	return days.map((day, index) =>
		outline(index.toString(), undefined === day ? {} : { Date: `2024.01.${day}` }),
	);
}

function keys(games: readonly PgnOutline[]): string {
	return games.map(({ key }) => key).join('');
}

describe('PgnSelection.oldestFirst', () => {
	it('orders by date whatever the order of the file', () => {
		expect(keys(PgnSelection.oldestFirst(dated('03', '01', '02'), {}))).toBe('120');
	});

	it('keeps the order of the file when nothing is dated', () => {
		expect(keys(PgnSelection.oldestFirst(dated(undefined, undefined, undefined), {}))).toBe('012');
	});

	it('leaves a game without a date beside its neighbours in the file', () => {
		expect(keys(PgnSelection.oldestFirst(dated('01', undefined, '03'), {}))).toBe('012');
	});

	it('reads ties backwards in a file that goes from newest to oldest', () => {
		expect(keys(PgnSelection.oldestFirst(dated('03', '03', '01'), {}))).toBe('210');
	});

	it('uses the header chosen in place of the date', () => {
		const games = [outline('0', { Played: '2024.05.02' }), outline('1', { Played: '2024.05.01' })];

		expect(keys(PgnSelection.oldestFirst(games, { Date: 'Played' }))).toBe('10');
	});
});

describe('PgnSelection.pick', () => {
	const games = dated('04', '03', '02', '01');

	it('picks nothing without room or without a count', () => {
		expect(PgnSelection.pick(games, {}, { scope: 'all', count: 0, room: 0 })).toEqual([]);
		expect(PgnSelection.pick(games, {}, { scope: 'last', count: 0, room: 9 })).toEqual([]);
		expect(PgnSelection.pick(games, {}, { scope: 'first', count: -2, room: 9 })).toEqual([]);
	});

	it('never picks more than fit', () => {
		expect(PgnSelection.pick(games, {}, { scope: 'first', count: 4, room: 3 })).toHaveLength(3);
	});

	it('keeps the most recent ones when not all of them fit', () => {
		expect(keys(PgnSelection.pick(games, {}, { scope: 'all', count: 0, room: 2 }))).toBe('10');
	});

	it('counts the first and the last ones by date', () => {
		expect(keys(PgnSelection.pick(games, {}, { scope: 'first', count: 2, room: 9 }))).toBe('32');
		expect(keys(PgnSelection.pick(games, {}, { scope: 'last', count: 2, room: 9 }))).toBe('10');
	});

	it('picks them all, the oldest first', () => {
		expect(keys(PgnSelection.pick(games, {}, { scope: 'all', count: 0, room: 9 }))).toBe('3210');
	});
});
