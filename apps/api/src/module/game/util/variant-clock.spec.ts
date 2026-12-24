import { gameClockAt, variantClockAt } from '@chesspecker/api-definitions';
import type { ClockedGame, GameClock } from '@chesspecker/api-definitions';

type Stamped = readonly [event: string | number, at: number];

const DAY = 86_400_000;

const BOTH_AT_EIGHT: readonly Stamped[] = [
	['e2e4', 125_000],
	['e7e5', 250_000],
];

function game(timeControl: string, events: readonly Stamped[]): ClockedGame {
	return {
		timeControl,
		startTurn: 'white',
		record: events.map(([event]) => event),
		elapsedMs: events.map(([, at]) => at),
	};
}

function clockAt(timeControl: string, events: readonly Stamped[], nowMs: number): GameClock {
	const clock = gameClockAt(game(timeControl, events), nowMs);

	if (undefined === clock) {
		throw new Error(`${timeControl} has no clock`);
	}

	return clock;
}

function delayLeft(clock: GameClock, nowMs: number): number {
	return clock.flagAtMs - nowMs - clock[clock.turn];
}

describe('the clocks of a variant with delay', () => {
	const cases = [
		{
			name: 'the rival has not answered yet, all within the delay',
			moves: [['g1f3', 253_000]] as Stamped[],
			askedAt: 255_000,
			asked: { white: 480_000, black: 480_000 },
			accepted: { white: 480_000, black: 489_000 },
			refused: { turn: 'black', white: 480_000, black: 492_000 },
			refusedDelay: 0,
		},
		{
			name: 'the rival has not answered yet, past the delay',
			moves: [['g1f3', 263_000]] as Stamped[],
			askedAt: 283_000,
			asked: { white: 472_000, black: 465_000 },
			accepted: { white: 452_000, black: 489_000 },
			refused: { turn: 'black', white: 472_000, black: 474_000 },
			refusedDelay: 0,
		},
		{
			name: 'the rival had answered, all within the delay',
			moves: [
				['g1f3', 253_000],
				['b8c6', 257_000],
			] as Stamped[],
			askedAt: 259_000,
			asked: { white: 480_000, black: 480_000 },
			accepted: { white: 476_000, black: 489_000 },
			refused: { turn: 'white', white: 480_000, black: 489_000 },
			refusedDelay: 3_000,
		},
		{
			name: 'the rival had answered, past the delay',
			moves: [
				['g1f3', 263_000],
				['b8c6', 283_000],
			] as Stamped[],
			askedAt: 290_000,
			asked: { white: 470_000, black: 465_000 },
			accepted: { white: 445_000, black: 489_000 },
			refused: { turn: 'white', white: 470_000, black: 474_000 },
			refusedDelay: 0,
		},
	];

	describe.each(cases)('$name', ({ moves, askedAt, asked, accepted, refused, refusedDelay }) => {
		const before = [...BOTH_AT_EIGHT, ...moves];
		const back = moves.length;
		const answeredAt = askedAt + 5_000;

		it('when it is asked for', () => {
			expect(clockAt('600~5', before, askedAt)).toMatchObject(asked);
			expect(variantClockAt(game('600~5', before), back, askedAt)).toEqual({
				white: accepted.white,
				black: 480_000,
			});
		});

		it('accepted', () => {
			const events: Stamped[] = [...before, [-back, askedAt], ['d2d4', answeredAt]];
			const clock = clockAt('600~5', events, answeredAt);

			expect(clock).toMatchObject({ turn: 'black', ...accepted });
			expect(delayLeft(clock, answeredAt)).toBe(5_000);
		});

		it('refused', () => {
			const events: Stamped[] = [...before, [-back, askedAt], [back, answeredAt]];
			const clock = clockAt('600~5', events, answeredAt);

			expect(clock).toMatchObject(refused);
			expect(delayLeft(clock, answeredAt)).toBe(refusedDelay);
		});
	});
});

describe('the clocks while a variant waits', () => {
	it('keeps the turn of the rival running, with the fixed bonus', () => {
		const events: Stamped[] = [
			['e2e4', 3_000],
			[-1, 5_000],
		];

		expect(clockAt('600', events, 8_000)).toEqual({
			turn: 'black',
			white: 597_000,
			black: 601_000,
			flagAtMs: 609_000,
			answerByMs: 20_000,
		});
	});

	it('stops whoever asked and runs the rival, when the rival had answered', () => {
		const events: Stamped[] = [
			['e2e4', 3_000],
			['e7e5', 4_000],
			[-2, 9_000],
		];

		expect(clockAt('600', events, 12_000)).toEqual({
			turn: 'black',
			white: 592_000,
			black: 602_000,
			flagAtMs: 614_000,
			answerByMs: 24_000,
		});
	});
});

describe('the clocks after a variant', () => {
	it('leaves only the fixed bonus when the window runs out', () => {
		const events: Stamped[] = [
			['e2e4', 3_000],
			['e7e5', 4_000],
			[-2, 9_000],
			[2, 24_000],
		];

		expect(clockAt('600', events, 24_000)).toEqual({
			turn: 'white',
			white: 592_000,
			black: 590_000,
			flagAtMs: 616_000,
			answerByMs: undefined,
		});
	});

	it('takes the increments of the undone moves away and gives the one of the variant', () => {
		const events: Stamped[] = [
			['e2e4', 5_000],
			['e7e5', 6_000],
			[-2, 10_000],
			['d2d4', 15_000],
		];

		expect(clockAt('600+2', events, 15_000)).toMatchObject({
			turn: 'black',
			white: 592_000,
			black: 609_000,
		});
	});

	it('undoes two own moves, before the rival answers the last one', () => {
		const events: Stamped[] = [
			...BOTH_AT_EIGHT,
			['g1f3', 253_000],
			['b8c6', 257_000],
			['f1c4', 267_000],
			[-3, 268_000],
			['d2d4', 273_000],
		];

		expect(clockAt('600~5', events, 273_000)).toMatchObject({
			turn: 'black',
			white: 467_000,
			black: 489_000,
		});
	});

	it('undoes two own moves, after the rival answered the last one', () => {
		const events: Stamped[] = [
			...BOTH_AT_EIGHT,
			['g1f3', 253_000],
			['b8c6', 257_000],
			['f1c4', 267_000],
			['f8c5', 271_000],
			[-4, 272_000],
			['d2d4', 277_000],
		];

		expect(clockAt('600~5', events, 277_000)).toMatchObject({
			turn: 'black',
			white: 463_000,
			black: 489_000,
		});
	});

	it('does not charge the time that a refused request had stopped', () => {
		const events: Stamped[] = [
			['e2e4', 3_000],
			['e7e5', 4_000],
			[-2, 9_000],
			[2, 12_000],
			['g1f3', 14_000],
		];

		expect(clockAt('600', events, 14_000)).toMatchObject({ white: 590_000, black: 611_600 });
		expect(clockAt('600', [...events, [-1, 15_000], ['d2d4', 18_000]], 18_000)).toMatchObject({
			white: 589_000,
			black: 624_200,
		});
	});

	it('gives the rival back what was spent before asking for a variant of their own', () => {
		const events: Stamped[] = [
			['e2e4', 3_000],
			['e7e5', 4_000],
			['g1f3', 5_000],
			[-2, 9_000],
			[2, 12_000],
			[-1, 14_000],
			['d2d4', 17_000],
		];

		expect(clockAt('600', events, 17_000)).toMatchObject({ white: 587_000, black: 611_600 });
	});
});

describe('the deadline by move with a variant', () => {
	it('is still the one of the rival when it was their turn', () => {
		const events: Stamped[] = [
			['e2e4', 1_000],
			[-1, 4_000],
		];

		expect(clockAt('1/86400', events, 5_000)).toEqual({
			turn: 'black',
			white: DAY,
			black: DAY - 4_000,
			flagAtMs: DAY + 1_000,
			answerByMs: undefined,
		});
		expect(clockAt('1/86400', [...events, ['d2d4', 6_000]], 6_000)).toMatchObject({
			turn: 'black',
			white: DAY,
			black: DAY,
			flagAtMs: DAY + 6_000,
		});
	});

	it('gives the rival a whole one to answer, and stops the one of whoever asked', () => {
		const events: Stamped[] = [
			['e2e4', 1_000],
			['e7e5', 5_000],
			[-2, 8_000],
		];

		expect(clockAt('1/86400', events, 9_000)).toMatchObject({
			turn: 'black',
			white: DAY - 3_000,
			black: DAY - 1_000,
			answerByMs: DAY + 8_000,
		});
		expect(clockAt('1/86400', [...events, [2, 10_000]], 10_000)).toMatchObject({
			turn: 'white',
			white: DAY - 3_000,
			black: DAY,
			flagAtMs: DAY + 7_000,
		});
	});
});
