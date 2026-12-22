import { effectiveVisibility } from './effective-visibility.util';

describe('effectiveVisibility', () => {
	it('puts the exception before the profile, wider or narrower', () => {
		expect(effectiveVisibility('everyone', 'nobody')).toBe('everyone');
		expect(effectiveVisibility('nobody', 'everyone')).toBe('nobody');
	});

	it('inherits the profile without an exception', () => {
		expect(effectiveVisibility(null, 'friends')).toBe('friends');
		expect(effectiveVisibility(undefined, 'everyone')).toBe('everyone');
	});
});
