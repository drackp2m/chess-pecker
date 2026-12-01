import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { ApiPuzzle } from '@chesspecker/api-definitions';
import { patchState } from '@ngrx/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_MOVE_SPEED } from '@app/definition/move-speed.type';
import { HINT_DELAY_MS } from '@app/definition/puzzle.type';
import { SyncDiscard } from '@app/definition/sync-discard.type';
import { I18n } from '@app/i18n';
import { PuzzleStore } from '@app/page/puzzle/store/puzzle/puzzle.store';
import { PuzzleLibraryStore } from '@app/page/puzzle/store/puzzle-library/puzzle-library.store';
import { TrainingRunStore } from '@app/page/training/store/training-run.store';
import { TrainingSolveSession } from '@app/page/training/store/training-solve-session';
import { AttemptDraftRow } from '@app/repository/definition/attempt-draft-schema.interface';
import { AttemptRow } from '@app/repository/definition/attempt-schema.interface';
import {
	TrainingCycleRow,
	TrainingRow,
} from '@app/repository/definition/training-schema.interface';
import { PuzzleAttemptRepository } from '@app/repository/puzzle-attempt.repository';
import { BoardPreferenceService } from '@app/service/board-preference.service';
import { ActivityStore } from '@app/store/activity.store';
import { SyncClashStore } from '@app/store/sync-clash.store';
import { SyncStore } from '@app/store/sync.store';
import { TrainingStore } from '@app/store/training.store';
import { CloseCycleUseCase } from '@app/use-case/close-cycle.use-case';
import { GetNextCycleItemUseCase } from '@app/use-case/get-next-cycle-item.use-case';
import { PuzzleMapper } from '@app/util/puzzle-mapper';
import { SOLVE_FLUSH_INTERVAL_MS } from '@app/util/solve-timer';

/** Black walks into the corner, White mates on the back rank: one move for the player. */
const BACK_RANK_MATE: ApiPuzzle = {
	uuid: 'puzzle-1',
	lichessId: 'AAA11',
	fen: '6k1/5ppp/8/8/8/8/8/R5K1 b - - 0 1',
	moves: ['g8h8', 'a1a8'],
	rating: 1500,
	themes: ['backRankMate'],
};

const OTHER_MATE: ApiPuzzle = { ...BACK_RANK_MATE, uuid: 'puzzle-2', lichessId: 'BBB22' };

const TRAINING: TrainingRow = {
	uuid: 'training-1',
	status: 'running',
	createdAt: new Date('2026-08-01T00:00:00.000Z'),
	updatedAt: new Date('2026-08-01T00:00:00.000Z'),
};

/** Long enough for both beats of the opponent's opening move: it lights up, then moves. */
const OPENING = 1500;

const OPENED_AT = '2026-08-03T10:00:00.000Z';

const STORED_DRAFT: AttemptDraftRow = {
	slotId: 'cycle-1/0',
	uuid: 'attempt-draft-1',
	trainingUuid: 'training-1',
	kind: 'cycle',
	cycleUuid: 'cycle-1',
	position: 0,
	puzzleUuid: 'puzzle-1',
	lichessId: 'AAA11',
	durationMs: 12_000,
	record: ['g8h8', 'a1a2', -1],
	freePlayRuns: [],
	hintUsed: true,
	mistakeCount: 1,
	createdAt: new Date('2026-08-03T09:00:00.000Z'),
	updatedAt: new Date('2026-08-03T09:00:12.000Z'),
};

const CYCLE: TrainingCycleRow = {
	uuid: 'cycle-1',
	trainingUuid: 'training-1',
	index: 1,
	status: 'running',
	order: [BACK_RANK_MATE.lichessId, OTHER_MATE.lichessId],
	createdAt: new Date('2026-08-01T00:00:00.000Z'),
	updatedAt: new Date('2026-08-01T00:00:00.000Z'),
};

function toSlot(puzzle: ApiPuzzle, position: number) {
	return { cycle: CYCLE, position, puzzle: PuzzleMapper.toRow(puzzle) };
}

function createCycle(cycleFinished = false) {
	return {
		nextItem: vi
			.fn()
			.mockResolvedValueOnce(toSlot(BACK_RANK_MATE, 0))
			.mockResolvedValue(toSlot(OTHER_MATE, 1)),
		close: vi.fn().mockResolvedValue(cycleFinished),
	};
}

type StoreName = 'attempt' | 'attemptDraft' | 'training' | 'calibrationRound' | 'cycle';

type SlotKey = readonly (string | number)[];

interface FakeTable {
	find: (key: string) => Promise<AttemptDraftRow | { readonly uuid: string } | undefined>;
	findBy: (name: string, key: SlotKey) => Promise<AttemptRow | undefined>;
	upsert: (row: AttemptRow | AttemptDraftRow) => Promise<void>;
	delete: (key: string) => Promise<void>;
}

/** Stands in for IndexedDB, and survives a reset so a reload can be replayed against it. */
function createAttemptStorage() {
	const rows = new Map<string, AttemptRow>();
	const drafts = new Map<string, AttemptDraftRow>();

	const put = (storeName: StoreName, row: AttemptRow | AttemptDraftRow): void => {
		if ('attempt' === storeName) {
			rows.set((row as AttemptRow).uuid, row as AttemptRow);

			return;
		}

		drafts.set((row as AttemptDraftRow).slotId, row as AttemptDraftRow);
	};

	const closed = (name: string, key: SlotKey): AttemptRow | undefined =>
		[...rows.values()].find((row) =>
			'cycleUuid-position' === name
				? row.cycleUuid === key[0] && row.position === key[1]
				: row.roundUuid === key[0] && row.puzzleUuid === key[1],
		);

	const table = (storeName: StoreName): FakeTable => ({
		find: (key) => Promise.resolve('attemptDraft' === storeName ? drafts.get(key) : { uuid: key }),
		findBy: (name, key) => Promise.resolve(closed(name, key)),
		upsert: (row) => {
			put(storeName, row);

			return Promise.resolve();
		},
		delete: (key) => {
			('attempt' === storeName ? rows : drafts).delete(key);

			return Promise.resolve();
		},
	});

	return {
		rows,
		drafts,
		transaction: vi.fn(
			(
				_stores: StoreName[],
				_mode: string,
				operation: (transaction: {
					table: (storeName: StoreName) => FakeTable;
				}) => Promise<unknown>,
			) => operation({ table }),
		),
	};
}

function attemptRepository(attempts: ReturnType<typeof createAttemptStorage>) {
	return Object.assign(new PuzzleAttemptRepository(), { transaction: attempts.transaction });
}

const DISCARD: SyncDiscard = { trainingUuid: 'training-1', startedAt: TRAINING.createdAt };

function configure(cycle: ReturnType<typeof createCycle>, attempts = createAttemptStorage()) {
	const training = { active: signal(TRAINING), load: vi.fn(() => Promise.resolve()) };

	TestBed.configureTestingModule({
		providers: [
			PuzzleLibraryStore,
			PuzzleStore,
			TrainingRunStore,
			TrainingSolveSession,
			{ provide: PuzzleAttemptRepository, useFactory: () => attemptRepository(attempts) },
			{ provide: GetNextCycleItemUseCase, useValue: { execute: cycle.nextItem } },
			{ provide: CloseCycleUseCase, useValue: { execute: cycle.close } },
			{ provide: ActivityStore, useValue: { refresh: vi.fn() } },
			{ provide: SyncStore, useValue: { isTreeBehind: () => false, push: vi.fn() } },
			{ provide: TrainingStore, useValue: training },
			{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
		],
	});

	return {
		attempts,
		training,
		session: TestBed.inject(TrainingSolveSession),
		run: TestBed.inject(TrainingRunStore),
		board: TestBed.inject(PuzzleStore),
		clashes: TestBed.inject(SyncClashStore),
	};
}

async function discarded(clashes: SyncClashStore, discard: SyncDiscard): Promise<void> {
	clashes.report(discard);
	TestBed.tick();
	await vi.advanceTimersByTimeAsync(0);
}

/** Enters the page: opens the run, lets the effects land and the opponent reply. */
async function enter(session: TrainingSolveSession): Promise<void> {
	await session.open();
	TestBed.tick();
	vi.advanceTimersByTime(OPENING);
	await vi.advanceTimersByTimeAsync(0);
}

function onlyRow(attempts: ReturnType<typeof createAttemptStorage>): AttemptRow | undefined {
	return [...attempts.rows.values()][0];
}

function onlyDraft(attempts: ReturnType<typeof createAttemptStorage>): AttemptDraftRow | undefined {
	return [...attempts.drafts.values()][0];
}

/** What the board does when the player finds the move, without playing the chess. */
async function settleSolved(board: PuzzleStore): Promise<void> {
	patchState(board, { result: 'solved', closure: 'found' });
	TestBed.tick();
	await vi.advanceTimersByTimeAsync(0);
}

/** The same for a miss, which grades the attempt without ending the exercise. */
async function settleFailed(board: PuzzleStore): Promise<void> {
	patchState(board, { result: 'failed' });
	TestBed.tick();
	await vi.advanceTimersByTimeAsync(0);
}

describe('TrainingSolveSession', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date(OPENED_AT));
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('opens the exercise the run deals onto the board', async () => {
		const { session, run, board } = configure(createCycle());

		await enter(session);

		expect(run.current()?.puzzle.uuid).toBe('puzzle-1');
		expect(board.puzzle()?.id).toBe('AAA11');
	});

	it('keeps the exercise and its board when the section is left and reopened', async () => {
		const cycle = createCycle();
		const { session, run, board } = configure(cycle);

		await enter(session);

		const cursor = board.cursor();

		session.pause();
		await enter(session);

		expect(cycle.nextItem).toHaveBeenCalledTimes(1);
		expect(run.current()?.puzzle.uuid).toBe('puzzle-1');
		expect(board.puzzle()?.id).toBe('AAA11');
		expect(board.cursor()).toBe(cursor);
	});

	/**
	 * The board is drawn from scratch on the way in, so the beat it was left mid-way
	 * through would otherwise be run again as if it had just been asked for.
	 */
	it('plays the move the line was left standing on when the exercise is opened again', async () => {
		const { session, board } = configure(createCycle());

		await enter(session);

		const settled = board.transition();

		session.pause();
		await session.open();

		expect(board.transition()).toBeUndefined();

		vi.advanceTimersByTime(OPENING);

		const replayed = board.transition();

		expect(board.cursor()).toBe(1);
		expect(replayed?.kind).toBe('forward');
		// A slide the board has already run is one no piece will run again, so the move
		// coming back comes back under a beat of its own.
		expect(replayed?.stages[0]?.tick).toBeGreaterThan(settled?.stages[0]?.tick ?? 0);
	});

	it('records only the time the exercise spent on screen', async () => {
		const { session, board, attempts } = configure(createCycle());

		await enter(session);
		vi.advanceTimersByTime(3000);

		session.pause();
		vi.advanceTimersByTime(60_000);
		session.resume();

		vi.advanceTimersByTime(2000);
		await settleSolved(board);
		await vi.advanceTimersByTimeAsync(0);

		expect(onlyRow(attempts)).toMatchObject({
			durationMs: OPENING + 3000 + 2000,
			solved: true,
		});
	});

	/**
	 * The wait behind the hint is the same measure as the duration above, so the board's
	 * clock is paused and picked up by the very calls that pause and pick up the attempt's.
	 */
	it('keeps the hint on the clock the duration is measured by', async () => {
		const { session, board } = configure(createCycle());

		await enter(session);
		vi.advanceTimersByTime(HINT_DELAY_MS - OPENING - 1000);

		session.pause();
		vi.advanceTimersByTime(60_000);
		session.resume();

		expect(board.canUseHint()).toBe(false);

		vi.advanceTimersByTime(1000);

		expect(board.canUseHint()).toBe(true);
	});

	it('stamps the attempt with when the exercise opened and when it settled', async () => {
		const { session, board, attempts } = configure(createCycle());

		await enter(session);
		await settleSolved(board);
		await vi.advanceTimersByTimeAsync(0);

		expect(onlyRow(attempts)).toMatchObject({
			createdAt: new Date(OPENED_AT),
			updatedAt: new Date('2026-08-03T10:00:01.500Z'),
		});
	});

	it('carries the clock across a round trip instead of restarting it', async () => {
		const { session, board, attempts } = configure(createCycle());

		await enter(session);
		vi.advanceTimersByTime(3000);

		session.pause();
		await enter(session);

		vi.advanceTimersByTime(2000);
		await settleSolved(board);
		await vi.advanceTimersByTimeAsync(0);

		expect(onlyRow(attempts)).toMatchObject({
			durationMs: OPENING + 3000 + OPENING + 2000,
		});
	});

	it('submits the attempt once, however many times the page is reopened', async () => {
		const cycle = createCycle();
		const { session, board } = configure(cycle);

		await enter(session);
		await settleSolved(board);

		session.pause();
		await enter(session);
		await settleSolved(board);

		expect(cycle.close).toHaveBeenCalledTimes(1);
	});

	it('starts a fresh run once the previous one is done', async () => {
		const cycle = createCycle(true);
		const { session, run, board } = configure(cycle);

		await enter(session);
		await settleSolved(board);

		expect(run.isDone()).toBe(true);

		session.pause();
		await enter(session);

		expect(cycle.nextItem).toHaveBeenCalledTimes(2);
		expect(run.current()?.puzzle.uuid).toBe('puzzle-2');
	});

	it('writes a draft attempt row as soon as the exercise is on the board', async () => {
		const { session, attempts } = configure(createCycle());

		await enter(session);

		expect(onlyDraft(attempts)).toMatchObject({
			trainingUuid: 'training-1',
			kind: 'cycle',
			slotId: 'cycle-1/0',
			cycleUuid: 'cycle-1',
			position: 0,
			lichessId: 'AAA11',
		});
		expect(onlyDraft(attempts)?.solved).toBeUndefined();
		expect(attempts.rows.size).toBe(0);
	});

	it('keeps the clock flowing into the row with nothing being played', async () => {
		const { session, attempts } = configure(createCycle());

		await enter(session);

		expect(onlyDraft(attempts)?.durationMs).toBe(OPENING);

		await vi.advanceTimersByTimeAsync(SOLVE_FLUSH_INTERVAL_MS * 2);

		expect(onlyDraft(attempts)?.durationMs).toBe(SOLVE_FLUSH_INTERVAL_MS * 2);
	});

	it('picks a stored draft back up instead of restarting the clock', async () => {
		const { session, attempts } = configure(createCycle());

		await enter(session);
		vi.advanceTimersByTime(3000);
		session.pause();
		await vi.advanceTimersByTimeAsync(0);

		TestBed.resetTestingModule();

		const cycle = createCycle();
		const reloaded = configure(cycle, attempts);

		await enter(reloaded.session);
		vi.advanceTimersByTime(2000);
		await settleSolved(reloaded.board);
		await vi.advanceTimersByTimeAsync(0);

		expect(onlyRow(attempts)).toMatchObject({
			durationMs: OPENING + 3000 + OPENING + 2000,
		});
		expect(attempts.rows.size).toBe(1);
		expect(attempts.drafts.size).toBe(0);
	});

	/**
	 * The regression the whole restore is for: the board a reload draws is the stored one,
	 * so what the flush writes back is what it read. Only the clock moves on.
	 */
	it('writes the stored record straight back while nothing is played on the board', async () => {
		const attempts = createAttemptStorage();

		attempts.drafts.set(STORED_DRAFT.slotId, STORED_DRAFT);

		const { session } = configure(createCycle(), attempts);

		await enter(session);
		await vi.advanceTimersByTimeAsync(SOLVE_FLUSH_INTERVAL_MS * 2);

		session.pause();
		await vi.advanceTimersByTimeAsync(0);

		expect(attempts.drafts.size).toBe(1);
		expect(onlyDraft(attempts)).toMatchObject({
			uuid: STORED_DRAFT.uuid,
			record: STORED_DRAFT.record,
			freePlayRuns: [],
			hintUsed: true,
			mistakeCount: 1,
		});
	});

	it('puts the stored board back, cursor and all, before anything is written', async () => {
		const attempts = createAttemptStorage();

		attempts.drafts.set(STORED_DRAFT.slotId, STORED_DRAFT);

		const { session, board } = configure(createCycle(), attempts);

		await enter(session);

		// `g8h8`, then the miss `a1a2` and the step back off it: two plies on the board with
		// the cursor standing behind the second.
		expect(board.line()).toHaveLength(2);
		expect(board.cursor()).toBe(1);
		expect(board.mistakeCount()).toBe(1);
		expect(board.hintUsed()).toBe(true);
	});

	it('carries the stored record into the attempt once the player finds the move', async () => {
		const attempts = createAttemptStorage();

		attempts.drafts.set(STORED_DRAFT.slotId, STORED_DRAFT);

		const { session, board } = configure(createCycle(), attempts);

		await enter(session);

		board.selectSquare('a1');
		board.selectSquare('a8');
		TestBed.tick();
		await vi.advanceTimersByTimeAsync(0);

		expect(attempts.drafts.size).toBe(0);
		expect(onlyRow(attempts)).toMatchObject({
			uuid: STORED_DRAFT.uuid,
			record: [...STORED_DRAFT.record, 'a1a8'],
			mistakeCount: 1,
			solved: true,
		});
	});

	it('holds the attempt back while the miss is still being worked on', async () => {
		const cycle = createCycle();
		const { session, board, attempts } = configure(cycle);

		await enter(session);
		await settleFailed(board);
		vi.advanceTimersByTime(4000);

		// The verdict is sealed, the exercise is not: nothing has been recorded, and the
		// clock is still running on it.
		expect(cycle.close).not.toHaveBeenCalled();
		expect(attempts.rows.size).toBe(0);

		patchState(board, { closure: 'revealed' });
		TestBed.tick();
		await vi.advanceTimersByTimeAsync(0);

		expect(cycle.close).toHaveBeenCalledWith('training-1', 'cycle-1');
		expect(onlyRow(attempts)).toMatchObject({ solved: false, durationMs: OPENING + 4000 });
	});

	it('seals the draft into an attempt once the exercise closes', async () => {
		const { session, board, attempts } = configure(createCycle());

		await enter(session);
		await settleSolved(board);
		await vi.advanceTimersByTimeAsync(0);

		expect(attempts.drafts.size).toBe(0);
		expect(onlyRow(attempts)).toMatchObject({
			solved: true,
			closure: 'found',
			clientRef: onlyRow(attempts)?.uuid,
		});
	});

	describe('when another device uploaded first', () => {
		it('tells which attempt the exercise on screen sealed', async () => {
			const { session, board, attempts, clashes } = configure(createCycle());

			await enter(session);
			await settleSolved(board);
			await vi.advanceTimersByTimeAsync(0);

			expect(clashes.onScreen()).toBe(onlyRow(attempts)?.uuid);
		});

		it('stops naming it once the next exercise is on the board', async () => {
			const { session, board, run, clashes } = configure(createCycle());

			await enter(session);
			await settleSolved(board);
			await vi.advanceTimersByTimeAsync(0);
			run.advance();
			TestBed.tick();

			expect(clashes.onScreen()).toBeNull();
		});

		it('stops naming it once the page is left', async () => {
			const { session, board, clashes } = configure(createCycle());

			await enter(session);
			await settleSolved(board);
			await vi.advanceTimersByTimeAsync(0);
			session.close();

			expect(clashes.onScreen()).toBeNull();
		});

		it('says on the board that the exercise on screen was solved elsewhere', async () => {
			const { session, board, run, attempts, clashes } = configure(createCycle());

			await enter(session);
			await settleSolved(board);
			await vi.advanceTimersByTimeAsync(0);
			await discarded(clashes, {
				...DISCARD,
				clash: { entity: 'attempt', clientRef: onlyRow(attempts)?.uuid ?? '' },
			});

			expect(run.isSolvedElsewhere()).toBe(true);
			expect(run.pending()).toBeNull();
			expect(run.notice()).toEqual({ key: I18n.training.SOLVED_ELSEWHERE });
		});

		it('looks the next exercise up again from what is left when asked for it', async () => {
			const cycle = createCycle();
			const { session, board, run, attempts, clashes, training } = configure(cycle);

			await enter(session);
			await settleSolved(board);
			await vi.advanceTimersByTimeAsync(0);
			await discarded(clashes, {
				...DISCARD,
				clash: { entity: 'attempt', clientRef: onlyRow(attempts)?.uuid ?? '' },
			});
			await session.restart();

			expect(training.load).toHaveBeenCalled();
			expect(cycle.nextItem).toHaveBeenCalledTimes(3);
			expect(run.isSolvedElsewhere()).toBe(false);
		});

		it('starts the run again at once when it hit something else on screen', async () => {
			const cycle = createCycle();
			const { session, clashes, training } = configure(cycle);

			await enter(session);
			await discarded(clashes, { ...DISCARD, clash: { entity: 'cycle', clientRef: 'cycle-1' } });

			expect(training.load).toHaveBeenCalled();
			expect(cycle.nextItem).toHaveBeenCalledTimes(2);
		});

		it('keeps the exercise half played when the run starts again', async () => {
			const { session, attempts, clashes } = configure(createCycle());

			await enter(session);
			vi.advanceTimersByTime(2000);
			await discarded(clashes, DISCARD);

			expect(attempts.drafts.get('cycle-1/0')).toMatchObject({ durationMs: OPENING + 2000 });
		});

		it('starts afresh on the next visit when the clash came while away', async () => {
			const cycle = createCycle();
			const { session, run, clashes, training } = configure(cycle);

			await enter(session);
			session.close();
			await discarded(clashes, DISCARD);

			expect(training.load).not.toHaveBeenCalled();
			expect(run.current()).toBeNull();

			await enter(session);

			expect(cycle.nextItem).toHaveBeenCalledTimes(2);
		});
	});
});
