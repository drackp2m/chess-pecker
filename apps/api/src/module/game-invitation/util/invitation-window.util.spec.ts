import { confirmWithinMs, isInvitationExpired } from './invitation-window.util';

const NOW = new Date('2026-12-23T10:00:00.000Z');

function ago(milliseconds: number): Date {
	return new Date(NOW.getTime() - milliseconds);
}

describe('invitation window', () => {
	beforeEach(() => {
		vi.useFakeTimers({ now: NOW });
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	describe('isInvitationExpired', () => {
		const week = 7 * 24 * 60 * 60 * 1000;

		it('expires an invitation a week after it was sent', () => {
			expect(isInvitationExpired(ago(week - 1))).toBe(false);
			expect(isInvitationExpired(ago(week))).toBe(true);
		});
	});

	describe('confirmWithinMs', () => {
		it('has nothing left to confirm when nobody is waiting', () => {
			expect(confirmWithinMs(null)).toBeNull();
			expect(confirmWithinMs(undefined)).toBeNull();
		});

		it('has nothing left to confirm after half a minute', () => {
			expect(confirmWithinMs(ago(30_000))).toBeNull();
		});

		it('says how much is left to confirm', () => {
			expect(confirmWithinMs(NOW)).toBe(30_000);
			expect(confirmWithinMs(ago(12_000))).toBe(18_000);
		});
	});
});
