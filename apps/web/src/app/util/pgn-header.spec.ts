import type { PgnHeaders, PgnOutline } from '@chesspecker/chess';
import { describe, expect, it } from 'vitest';

import { PgnHeader } from '@app/util/pgn-header';

function outline(headers: PgnHeaders): PgnOutline {
	return { headers, key: JSON.stringify(headers), start: 0, end: 0 };
}

describe('PgnHeader.read', () => {
	it.each(['????.??.??', '2024.13.01', '2023.02.30', '0000.00.00', 'yesterday', ''])(
		'takes %j for a missing date',
		(date) => {
			expect(PgnHeader.read({ Date: date }, 'Date')).toBeUndefined();
		},
	);

	it.each(['?', ' ', '-'])('takes %j for a missing name', (name) => {
		expect(PgnHeader.read({ White: name }, 'White')).toBeUndefined();
	});

	it.each([
		['2024.03.09', '2024.03.09'],
		['2024-3-9', '2024.03.09'],
		['2024.??.??', '2024.??.??'],
		['2024.02.29T10:00:00Z', '2024.02.29'],
	])('reads the date %j', (date, expected) => {
		expect(PgnHeader.read({ Date: date }, 'Date')).toBe(expected);
	});

	it('uses the chosen header only where the key one is missing', () => {
		const fallbacks = { Date: 'UTCDate' };

		expect(PgnHeader.read({ UTCDate: '2024.03.09' }, 'Date', fallbacks)).toBe('2024.03.09');
		expect(PgnHeader.read({ Date: '2020.01.01', UTCDate: '2024.03.09' }, 'Date', fallbacks)).toBe(
			'2020.01.01',
		);
	});

	it('takes for missing a chosen header whose value is no use', () => {
		expect(PgnHeader.read({ Round: '3' }, 'Date', { Date: 'Round' })).toBeUndefined();
	});
});

describe('PgnHeader.timeOf', () => {
	it('knows nothing of a game without a date, even if it has a time', () => {
		expect(PgnHeader.timeOf({ UTCTime: '10:00:00' })).toBeUndefined();
	});

	it('adds the time of day when there is one', () => {
		expect(PgnHeader.timeOf({ Date: '2024.03.09' })).toBe(Date.UTC(2024, 2, 9));
		expect(PgnHeader.timeOf({ Date: '2024.03.09', UTCTime: '10:20:30' })).toBe(
			Date.UTC(2024, 2, 9, 10, 20, 30),
		);
	});
});

describe('PgnHeader.gapsOf', () => {
	it('finds none when every game has its key headers', () => {
		const game = outline({ Date: '2024.03.09', White: 'Ana', Black: 'Bea' });

		expect(PgnHeader.gapsOf([game])).toEqual([]);
	});

	it('does not ask for a header nothing in the file can stand in for', () => {
		expect(PgnHeader.gapsOf([outline({ White: 'Ana', Black: 'Bea' })])).toEqual([]);
	});

	it('offers what could stand in, the most frequent first, counting only the games lacking it', () => {
		const names = { White: 'Ana', Black: 'Bea' };
		const games = [
			outline({ ...names, Date: '2024.03.09', EventDate: '2024.03.01' }),
			outline({ ...names, EventDate: '2024.03.01', UTCDate: '2024.03.02', Round: '3' }),
			outline({ ...names, UTCDate: '2024.03.03' }),
		];

		expect(PgnHeader.gapsOf(games)).toEqual([
			{
				header: 'Date',
				games: 2,
				candidates: [
					{ name: 'UTCDate', games: 2 },
					{ name: 'EventDate', games: 1 },
				],
			},
		]);
	});
});
