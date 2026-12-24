import { canOfferDraw } from '@chesspecker/api-definitions';

describe('canOfferDraw', () => {
	it('is free for whoever has not offered', () => {
		expect(canOfferDraw(null, 'white', 0)).toBe(true);
		expect(canOfferDraw({ by: 'black', at: 5, status: 'pending' }, 'white', 5)).toBe(true);
	});

	it('waits for the answer, however long it takes', () => {
		expect(canOfferDraw({ by: 'white', at: 5, status: 'pending' }, 'white', 20)).toBe(false);
	});

	it.each([
		[5, false],
		[8, false],
		[9, true],
	])('declined at ply 5, at ply %i says %s', (plies, isAllowed) => {
		expect(canOfferDraw({ by: 'white', at: 5, status: 'declined' }, 'white', plies)).toBe(
			isAllowed,
		);
	});
});
