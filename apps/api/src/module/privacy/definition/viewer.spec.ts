import { User } from '../../user/user.entity';

import { Viewer } from './viewer';

describe('Viewer', () => {
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	function viewer({ friends = [], blocked = [] }: { friends?: string[]; blocked?: string[] } = {}) {
		return new Viewer('ada', { friends: new Set(friends), blocked: new Set(blocked) });
	}

	describe('is', () => {
		it('is nobody else, and not a missing user either', () => {
			expect(viewer().is(bob)).toBe(false);
			expect(viewer().is(null)).toBe(false);
			expect(viewer().is(undefined)).toBe(false);
		});

		it('is the user with its uuid', () => {
			expect(viewer().is(ada)).toBe(true);
		});
	});

	describe('isIncludedBy', () => {
		it('includes yourself, even when you let nobody in', () => {
			expect(viewer().isIncludedBy({ user: ada, visibility: 'nobody' })).toBe(true);
		});

		it('leaves out somebody blocked, even from everyone', () => {
			const blocked = viewer({ friends: ['bob'], blocked: ['bob'] });

			expect(blocked.isIncludedBy({ user: bob, visibility: 'everyone' })).toBe(false);
			expect(blocked.isIncludedBy({ user: bob, visibility: 'friends' })).toBe(false);
		});

		it('includes a stranger only in everyone', () => {
			expect(viewer().isIncludedBy({ user: bob, visibility: 'everyone' })).toBe(true);
			expect(viewer().isIncludedBy({ user: bob, visibility: 'friends' })).toBe(false);
			expect(viewer().isIncludedBy({ user: bob, visibility: 'nobody' })).toBe(false);
		});

		it('includes a friend in everything but nobody', () => {
			const friend = viewer({ friends: ['bob'] });

			expect(friend.isIncludedBy({ user: bob, visibility: 'everyone' })).toBe(true);
			expect(friend.isIncludedBy({ user: bob, visibility: 'friends' })).toBe(true);
			expect(friend.isIncludedBy({ user: bob, visibility: 'nobody' })).toBe(false);
		});
	});

	describe('levelsOf', () => {
		it('reaches every level of yourself', () => {
			expect(viewer().levelsOf(ada)).toStrictEqual(['nobody', 'friends', 'everyone']);
		});

		it('reaches no level of somebody blocked, even a friend', () => {
			expect(viewer({ friends: ['bob'], blocked: ['bob'] }).levelsOf(bob)).toStrictEqual([]);
		});

		it('reaches only everyone of a stranger, and friends too of a friend', () => {
			expect(viewer().levelsOf(bob)).toStrictEqual(['everyone']);
			expect(viewer({ friends: ['bob'] }).levelsOf(bob)).toStrictEqual(['friends', 'everyone']);
		});
	});
});
