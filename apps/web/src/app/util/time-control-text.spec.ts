import { describe, expect, it } from 'vitest';

import { I18n } from '@app/i18n';
import { TimeControlText } from '@app/util/time-control-text';

describe('TimeControlText.time', () => {
	it.each(['nonsense', '100', '0+1', '1/5400'])('has no words for %s', (value) => {
		expect(TimeControlText.time(value)).toBeUndefined();
	});

	it.each([
		['600~3', { key: I18n.match.CLOCK_MINUTES, params: { minutes: 10 } }],
		['7200', { key: I18n.match.CLOCK_HOURS, params: { hours: 2 } }],
		['1/172800', { key: I18n.match.CLOCK_DAYS, params: { days: 2 } }],
	])('names the time of %s', (value, text) => {
		expect(TimeControlText.time(value)).toEqual(text);
	});
});

describe('TimeControlText.bonus', () => {
	it.each(['nonsense', '600', '1/86400'])('finds nothing added in %s', (value) => {
		expect(TimeControlText.bonus(value)).toBeUndefined();
	});

	it('tells an increment from a delay', () => {
		expect(TimeControlText.bonus('600+2')).toEqual({
			key: I18n.match.CLOCK_INCREMENT,
			params: { seconds: 2 },
		});
		expect(TimeControlText.bonus('600~3')).toEqual({
			key: I18n.match.CLOCK_DELAY,
			params: { seconds: 3 },
		});
	});
});
