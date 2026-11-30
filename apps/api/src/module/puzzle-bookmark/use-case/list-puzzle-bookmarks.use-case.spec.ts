import { Test, TestingModule } from '@nestjs/testing';
import { mock, mockReset } from 'vitest-mock-extended';

import { Puzzle } from '../../puzzle/puzzle.entity';
import { User } from '../../user/user.entity';
import { PuzzleBookmarkType } from '../definition/puzzle-bookmark-type.enum';
import { PuzzleBookmark } from '../puzzle-bookmark.entity';
import { PuzzleBookmarkRepository } from '../puzzle-bookmark.repository';

import { ListPuzzleBookmarksUseCase } from './list-puzzle-bookmarks.use-case';

const CREATED = new Date('2026-08-01T10:00:00.000Z');
const UPDATED = new Date('2026-08-02T10:00:00.000Z');

describe('ListPuzzleBookmarksUseCase', () => {
	let useCase: ListPuzzleBookmarksUseCase;

	const puzzleBookmarkRepository = mock<PuzzleBookmarkRepository>();
	const user = new User({ uuid: 'user-uuid', username: 'drackp2m' });

	const bookmark = (attemptUuid?: string): PuzzleBookmark =>
		new PuzzleBookmark({
			uuid: 'bookmark-uuid',
			user,
			puzzle: new Puzzle({ uuid: 'puzzle-uuid', lichessId: 'AbCd1' }),
			type: PuzzleBookmarkType.Hard,
			...(undefined === attemptUuid ? {} : { attemptUuid }),
			createdAt: CREATED,
			updatedAt: UPDATED,
		});

	beforeAll(async () => {
		const module: TestingModule = await Test.createTestingModule({
			providers: [
				ListPuzzleBookmarksUseCase,
				{ provide: PuzzleBookmarkRepository, useValue: puzzleBookmarkRepository },
			],
		}).compile();

		useCase = module.get(ListPuzzleBookmarksUseCase);
	});

	beforeEach(() => {
		mockReset(puzzleBookmarkRepository);
		puzzleBookmarkRepository.getMany.mockResolvedValue([]);
	});

	it("asks for the caller's bookmarks with the exercise each one is on", async () => {
		await useCase.execute(user);

		expect(puzzleBookmarkRepository.getMany).toHaveBeenCalledWith(
			{ user: 'user-uuid' },
			{ populate: ['puzzle'] },
		);
	});

	it('answers nothing for a user who never filed an exercise', async () => {
		expect(await useCase.execute(user)).toStrictEqual([]);
	});

	it('leaves the attempt out of a bookmark the database hands back without one', async () => {
		const stored = bookmark();

		Object.assign(stored, { attemptUuid: null });
		puzzleBookmarkRepository.getMany.mockResolvedValue([stored]);

		expect(await useCase.execute(user)).toStrictEqual([
			{
				uuid: 'bookmark-uuid',
				lichessId: 'AbCd1',
				type: PuzzleBookmarkType.Hard,
				createdAt: CREATED.toISOString(),
				updatedAt: UPDATED.toISOString(),
			},
		]);
	});

	it('names each exercise by its Lichess id, with the attempt it was filed from', async () => {
		puzzleBookmarkRepository.getMany.mockResolvedValue([bookmark('attempt-uuid')]);

		expect(await useCase.execute(user)).toStrictEqual([
			{
				uuid: 'bookmark-uuid',
				lichessId: 'AbCd1',
				type: PuzzleBookmarkType.Hard,
				attemptUuid: 'attempt-uuid',
				createdAt: CREATED.toISOString(),
				updatedAt: UPDATED.toISOString(),
			},
		]);
	});
});
