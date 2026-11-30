import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { Puzzle } from '../../puzzle/puzzle.entity';
import { User } from '../../user/user.entity';
import { PuzzleBookmarkType } from '../definition/puzzle-bookmark-type.enum';
import { PuzzleBookmarkHistory } from '../puzzle-bookmark-history.entity';
import { PuzzleBookmarkRepository } from '../puzzle-bookmark.repository';

import { ListPuzzleBookmarkHistoryUseCase } from './list-puzzle-bookmark-history.use-case';

const FILED = new Date('2026-08-01T10:00:00.000Z');
const REMOVED = new Date('2026-08-02T10:00:00.000Z');

describe('ListPuzzleBookmarkHistoryUseCase', () => {
	let useCase: ListPuzzleBookmarkHistoryUseCase;

	const puzzleBookmarkRepository = mock<PuzzleBookmarkRepository>();
	const user = new User({ uuid: 'user-uuid', username: 'drackp2m' });
	const puzzle = new Puzzle({ uuid: 'puzzle-uuid', lichessId: 'AbCd1' });

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ListPuzzleBookmarkHistoryUseCase,
				{ provide: PuzzleBookmarkRepository, useValue: puzzleBookmarkRepository },
			],
		}).compile();

		useCase = module.get(ListPuzzleBookmarkHistoryUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleBookmarkRepository);
		puzzleBookmarkRepository.getHistory.mockResolvedValue([]);
	});

	it("asks for the caller's history", async () => {
		await useCase.execute(user);

		expect(puzzleBookmarkRepository.getHistory).toHaveBeenCalledWith('user-uuid');
	});

	it('answers nothing for a user who never filed an exercise', async () => {
		expect(await useCase.execute(user)).toStrictEqual([]);
	});

	it('presents a removal the database hands back as an event with no list and no attempt', async () => {
		const removal = new PuzzleBookmarkHistory({
			uuid: 'removal-uuid',
			user,
			puzzle,
			createdAt: REMOVED,
		});

		Object.assign(removal, { type: null, attemptUuid: null });
		puzzleBookmarkRepository.getHistory.mockResolvedValue([removal]);

		expect(await useCase.execute(user)).toStrictEqual([
			{ uuid: 'removal-uuid', lichessId: 'AbCd1', type: null, createdAt: REMOVED.toISOString() },
		]);
	});

	it('presents each event in the order it came, with the attempt it was filed from', async () => {
		puzzleBookmarkRepository.getHistory.mockResolvedValue([
			new PuzzleBookmarkHistory({
				uuid: 'filing-uuid',
				user,
				puzzle,
				type: PuzzleBookmarkType.Favorite,
				attemptUuid: 'attempt-uuid',
				createdAt: FILED,
			}),
			new PuzzleBookmarkHistory({ uuid: 'removal-uuid', user, puzzle, createdAt: REMOVED }),
		]);

		expect(await useCase.execute(user)).toStrictEqual([
			{
				uuid: 'filing-uuid',
				lichessId: 'AbCd1',
				type: PuzzleBookmarkType.Favorite,
				createdAt: FILED.toISOString(),
				attemptUuid: 'attempt-uuid',
			},
			{ uuid: 'removal-uuid', lichessId: 'AbCd1', type: null, createdAt: REMOVED.toISOString() },
		]);
	});
});
