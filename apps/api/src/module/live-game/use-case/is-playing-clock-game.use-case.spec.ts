import type { LiveGame } from '@chesspecker/api-definitions';
import { mock } from 'vitest-mock-extended';

import { IsPlayingClockGameUseCase } from './is-playing-clock-game.use-case';
import { ListLiveGamesUseCase } from './list-live-games.use-case';

describe('IsPlayingClockGameUseCase', () => {
	const listLiveGames = mock<ListLiveGamesUseCase>();
	const useCase = new IsPlayingClockGameUseCase(listLiveGames);

	it.each([
		[[], false],
		[['1/172800'], false],
		[['1/172800', '600+2'], true],
	])('for %j says %s', async (timeControls, isPlaying) => {
		listLiveGames.execute.mockResolvedValue(
			timeControls.map((timeControl) => mock<LiveGame>({ status: 'playing', timeControl })),
		);

		await expect(useCase.execute('ada')).resolves.toBe(isPlaying);
		expect(listLiveGames.execute).toHaveBeenCalledWith('ada');
	});

	it('does not count a game that has just run out of time', async () => {
		listLiveGames.execute.mockResolvedValue([
			mock<LiveGame>({ status: 'over', timeControl: '600' }),
		]);

		await expect(useCase.execute('ada')).resolves.toBe(false);
	});
});
