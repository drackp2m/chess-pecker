import { Game } from '../../game/game.entity';
import { User } from '../../user/user.entity';

import { endingFor } from './game-ending.util';

describe('endingFor', () => {
	const ada = new User({ uuid: 'ada', username: 'ada' });
	const bob = new User({ uuid: 'bob', username: 'bob' });

	function game(over: Partial<Game>): Game {
		return new Game({ white: ada, black: bob, ...over });
	}

	it('has none while the game is being played', () => {
		expect(endingFor(game({ result: null, termination: null }), 'ada')).toBeNull();
	});

	it('is the same for both when it is a draw', () => {
		const drawn = game({ result: '1/2-1/2', termination: 'agreement' });
		const ending = { outcome: 'drawn', termination: 'agreement' };

		expect(endingFor(drawn, 'ada')).toEqual(ending);
		expect(endingFor(drawn, 'bob')).toEqual(ending);
	});

	it.each([
		['1-0', 'won', 'lost'],
		['0-1', 'lost', 'won'],
	] as const)('tells who won with %s', (result, white, black) => {
		const over = game({ result, termination: 'resignation' });

		expect(endingFor(over, 'ada')).toEqual({ outcome: white, termination: 'resignation' });
		expect(endingFor(over, 'bob')).toEqual({ outcome: black, termination: 'resignation' });
	});
});
