import { Viewer } from '../../privacy/definition/viewer';
import { User } from '../../user/user.entity';
import { Game } from '../game.entity';

import { canSeeGame, gamePeople } from './game-people.util';

describe('game people', () => {
	const ada = new User({ uuid: 'ada', username: 'ada', gameVisibility: 'everyone' });
	const bob = new User({ uuid: 'bob', username: 'bob', gameVisibility: 'nobody' });
	const stranger = new Viewer('carol', { friends: new Set(), blocked: new Set() });

	describe('gamePeople', () => {
		it('is each player with their own exception or their profile', () => {
			const game = new Game({
				kind: 'friend',
				owner: ada,
				white: ada,
				black: bob,
				blackVisibility: 'friends',
			});

			expect(gamePeople(game)).toStrictEqual([
				{ user: ada, visibility: 'everyone' },
				{ user: bob, visibility: 'friends' },
			]);
		});

		it('is only the owner in a game against the engine', () => {
			const game = new Game({ kind: 'engine', owner: ada, black: ada });

			expect(gamePeople(game)).toStrictEqual([{ user: ada, visibility: 'everyone' }]);
		});

		it('is whoever imported it in an imported game', () => {
			const game = new Game({ kind: 'imported', owner: bob });

			expect(gamePeople(game)).toStrictEqual([{ user: bob, visibility: 'nobody' }]);
		});
	});

	describe('canSeeGame', () => {
		it('hides a game nobody in it lets the viewer see', () => {
			expect(
				canSeeGame(stranger, new Game({ kind: 'engine', owner: bob, white: bob, black: null })),
			).toBe(false);
		});

		it('shows a game as soon as one of its players includes the viewer', () => {
			expect(
				canSeeGame(stranger, new Game({ kind: 'friend', owner: bob, white: bob, black: ada })),
			).toBe(true);
		});
	});
});
