import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
	ChessFen,
	ChessNotation,
	ChessPosition,
	ChessRecord,
	PieceColor,
} from '@chesspecker/chess';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MatchOpponentModel, MatchSnapshot } from '@app/definition/match.type';
import { DEFAULT_MOVE_SPEED } from '@app/definition/move-speed.type';
import { I18n } from '@app/i18n';
import { EngineOpponent } from '@app/page/play/service/engine-opponent';
import { MATCH_OPPONENT, OpponentTurn } from '@app/page/play/service/match-opponent';
import { SpectatorOpponent } from '@app/page/play/service/spectator-opponent';
import { StockfishOpponentService } from '@app/page/play/service/stockfish-opponent.service';
import type { StockfishElo } from '@app/page/play/service/stockfish-opponent.service';
import { UciGame } from '@app/page/play/service/uci-engine';
import { DEFAULT_ELO } from '@app/page/play/store/match-state';
import { MatchStore } from '@app/page/play/store/match.store';
import { BoardPreferenceService } from '@app/service/board-preference.service';

/** Long enough for both beats: the machine thinks, lights its piece up, then moves. */
const OPPONENT_DELAY = 1500;

const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const BEFORE_SCHOLAR_MATE = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

function savedGame(over: Partial<MatchSnapshot> = {}): MatchSnapshot {
	return {
		uuid: crypto.randomUUID(),
		startFen: INITIAL_FEN,
		record: [],
		explorations: [],
		playerColor: 'white',
		opponentModel: 'legacy',
		stockfishElo: DEFAULT_ELO,
		showAnalysis: undefined,
		orientation: 'white',
		status: 'playing',
		...over,
	};
}

/** Opens a fresh game the way the board page does: from a stored row, through `restore`. */
function begin(
	store: MatchStore,
	playerColor: PieceColor = 'white',
	startFen = INITIAL_FEN,
	opponentModel: MatchOpponentModel = 'legacy',
): void {
	store.restore(savedGame({ startFen, playerColor, opponentModel, orientation: playerColor }));
}

/** The board preference is stubbed whole, so no test reaches IndexedDB for a delay. */
function createEmptyStore(): MatchStore {
	TestBed.configureTestingModule({
		providers: [
			MatchStore,
			{ provide: MATCH_OPPONENT, useClass: EngineOpponent },
			{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
		],
	});

	return TestBed.inject(MatchStore);
}

function createStore(): MatchStore {
	const store = createEmptyStore();

	begin(store);

	return store;
}

/** Lets the machine's scheduled reply fire. */
async function letMachineMove(): Promise<void> {
	await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);
}

describe('MatchStore', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('starts the player as white with an untouched board', () => {
		const store = createStore();

		expect(store.playerColor()).toBe('white');
		expect(store.isPlayerTurn()).toBe(true);
		expect(store.history()).toHaveLength(0);
		expect(store.legalMoves()).toHaveLength(20);
	});

	it('answers the player with a machine move written in notation', async () => {
		const store = createStore();

		expect(store.playNotation('e4')).toBe(true);
		expect(store.history()).toHaveLength(1);
		expect(store.isOpponentThinking()).toBe(true);

		await letMachineMove();

		expect(store.history()).toHaveLength(2);
		expect(store.history()[1]?.color).toBe('black');
		expect(store.history()[1]?.san).toMatch(/^[a-hKQRBNO]/);
		expect(store.isPlayerTurn()).toBe(true);
	});

	it('lights the machine piece up before it actually moves', async () => {
		const store = createStore();

		store.playNotation('e4');
		await vi.advanceTimersByTimeAsync(400);

		// First beat: a move is announced but the board has not changed.
		const announced = store.announcedMove();

		expect(announced).toBeDefined();
		expect(announced?.color).toBe('black');
		expect(store.history()).toHaveLength(1);

		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);

		// Second beat: the highlight clears and that same move is on the board.
		expect(store.announcedMove()).toBeUndefined();
		expect(store.history()).toHaveLength(2);
		expect(store.history()[1]?.from).toBe(announced?.from);
		expect(store.history()[1]?.to).toBe(announced?.to);
	});

	it('lets the machine open the game when the player takes black', async () => {
		const store = createEmptyStore();

		begin(store, 'black');

		expect(store.playerColor()).toBe('black');
		expect(store.orientation()).toBe('black');
		expect(store.isPlayerTurn()).toBe(false);

		await letMachineMove();

		expect(store.history()).toHaveLength(1);
		expect(store.history()[0]?.color).toBe('white');
		expect(store.isPlayerTurn()).toBe(true);
	});

	it('reports a played move as a transition, and none after going back to the start', () => {
		const store = createStore();

		store.playNotation('e4');

		expect(store.transition()?.kind).toBe('played');
		expect(store.transition()?.stages[0]?.slides).toEqual([{ from: 'e2', to: 'e4' }]);

		vi.advanceTimersByTime(OPPONENT_DELAY);
		store.rewind();

		expect(store.transition()).toBeUndefined();
	});

	it('rejects notation that is not legal and reports it', () => {
		const store = createStore();

		expect(store.playNotation('e5')).toBe(false);
		expect(store.notationError()).toEqual({
			key: I18n.match.ILLEGAL_MOVE,
			params: { notation: 'e5' },
		});
		expect(store.history()).toHaveLength(0);

		store.dismissError();

		expect(store.notationError()).toBeUndefined();
	});

	it('moves a piece through square selection', () => {
		const store = createStore();

		store.selectSquare('e2');

		expect(store.selected()).toBe('e2');
		expect(store.movesFromSelection()).toHaveLength(2);

		store.selectSquare('e4');

		expect(store.selected()).toBeUndefined();
		expect(store.history()[0]?.san).toBe('e4');
	});

	it('asks which piece to promote to before playing the move', () => {
		const store = createStore();

		begin(store, 'white', '4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
		store.selectSquare('a7');
		store.selectSquare('a8');

		expect(store.pendingPromotion()).toEqual({ from: 'a7', to: 'a8' });
		expect(store.history()).toHaveLength(0);

		store.completePromotion('rook');

		// The new rook checks the king along the eighth rank.
		expect(store.history()[0]?.san).toBe('a8=R+');
		expect(store.position().board[0]).toEqual({ type: 'rook', color: 'white' });
	});

	it('lets the player move again from an earlier turn and drops what followed', async () => {
		const store = createStore();

		store.playNotation('e4');
		await letMachineMove();
		store.stepBackward();
		store.stepBackward();

		expect(store.isLocked()).toBe(false);
		expect(store.fen()).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

		store.selectSquare('d2');
		store.selectSquare('d4');

		expect(store.moves().map((move) => move.san)).toEqual(['d4']);
		expect(store.isLive()).toBe(true);
		expect(store.isOpponentThinking()).toBe(true);

		await letMachineMove();

		expect(store.moves()).toHaveLength(2);
		expect(store.isPlayerTurn()).toBe(true);
	});

	it('keeps the board locked on a past turn that belongs to the machine', async () => {
		const store = createStore();

		store.playNotation('e4');
		await letMachineMove();
		store.stepBackward();

		expect(store.canMove()).toBe(false);
		expect(store.isLocked()).toBe(true);

		store.selectSquare('e7');

		expect(store.selected()).toBeUndefined();
	});

	it('opens a game from a position of its own', () => {
		const store = createEmptyStore();

		begin(store, 'black', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 b - - 0 1');

		expect(store.playerColor()).toBe('black');
		expect(store.isPlayerTurn()).toBe(true);
		expect(store.history()).toHaveLength(0);
	});

	it('stops the match once the machine is checkmated', async () => {
		const store = createStore();

		// Scholar's mate, with the machine forced into the losing side.
		begin(store, 'white', BEFORE_SCHOLAR_MATE);
		store.playNotation('Qxf7');

		expect(store.status()).toBe('checkmate');
		expect(store.isFinished()).toBe(true);
		expect(store.history()[0]?.san).toBe('Qxf7#');

		await letMachineMove();

		expect(store.history()).toHaveLength(1);
	});

	it('leaves the record alone looking back on a mate, and walks it with the next move', () => {
		const store = createStore();

		begin(store, 'white', BEFORE_SCHOLAR_MATE);
		store.playNotation('Qxf7');
		store.stepBackward();

		expect(store.record()).toEqual(['f3f7']);

		store.selectSquare('c4');
		store.selectSquare('f7');

		expect(store.record()).toEqual(['f3f7', -1, 'c4f7']);
		expect(store.status()).toBe('playing');
	});

	it('writes no exploration once the game is over', () => {
		const store = createStore();

		begin(store, 'white', BEFORE_SCHOLAR_MATE);
		store.playNotation('Qxf7');
		store.toggleExploration();
		store.stepBackward();
		store.selectSquare('c4');
		store.selectSquare('f7');

		expect(store.history().map((move) => move.san)).toEqual(['Bxf7+']);
		expect(store.explorations()).toEqual([]);
		expect(store.record()).toEqual(['f3f7']);
	});

	it('steps back through the game without undoing it', async () => {
		const store = createStore();

		store.playNotation('e4');
		await letMachineMove();
		store.stepBackward();

		expect(store.history()).toHaveLength(1);
		expect(store.moves()).toHaveLength(2);
		expect(store.isLocked()).toBe(true);
		expect(store.transition()?.kind).toBe('backward');

		store.stepForward();

		expect(store.history()).toHaveLength(2);
		expect(store.isPlayerTurn()).toBe(true);

		store.rewind();

		expect(store.history()).toHaveLength(0);
		expect(store.canStepBackward()).toBe(false);
		expect(store.moves()).toHaveLength(2);
	});

	it('explores both sides without touching the game', () => {
		const store = createStore();

		store.toggleExploration();
		store.selectSquare('e2');
		store.selectSquare('e4');
		store.selectSquare('e7');
		store.selectSquare('e5');

		expect(store.history().map((move) => move.san)).toEqual(['e4', 'e5']);
		expect(store.moves()).toHaveLength(0);
		expect(store.isOpponentThinking()).toBe(false);

		store.toggleExploration();

		expect(store.history()).toHaveLength(0);
		expect(store.fen()).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
	});

	it('ends the game on resignation and only then offers a new one', async () => {
		const store = createStore();

		store.playNotation('e4');

		expect(store.canStartOver()).toBe(false);

		store.resign();

		expect(store.status()).toBe('resigned');
		expect(store.isFinished()).toBe(true);
		expect(store.canStartOver()).toBe(true);

		await letMachineMove();

		expect(store.moves()).toHaveLength(1);
	});

	it('declines a draw on an even board and takes no second offer on the same move', async () => {
		const store = createStore();

		await store.offerDraw();

		expect(store.status()).toBe('playing');
		expect(store.isDrawDeclined()).toBe(true);
		expect(store.canOfferDraw()).toBe(false);
	});

	it('accepts a draw when the machine is behind on material', async () => {
		const store = createStore();

		begin(store, 'white', '4k3/8/8/8/8/8/8/Q3K3 w - - 0 1');
		await store.offerDraw();

		expect(store.status()).toBe('agreed');
		expect(store.isFinished()).toBe(true);
	});

	it('puts a saved game back from its snapshot', async () => {
		const store = createStore();

		store.playNotation('e4');
		await letMachineMove();

		const snapshot = store.snapshot();
		const fen = store.fen();

		begin(store);
		store.restore(snapshot);

		expect(store.uuid()).toBe(snapshot.uuid);
		expect(store.moves()).toHaveLength(2);
		expect(store.status()).toBe('playing');
		expect(store.isPlayerTurn()).toBe(true);
		expect(store.fen()).toBe(fen);
	});

	it('opens a saved game on the board its record left it on', () => {
		const store = createEmptyStore();

		store.restore(savedGame({ record: ['e2e4', 'e7e5', -1] }));

		expect(store.moves()).toHaveLength(2);
		expect(store.history().map((move) => move.san)).toEqual(['e4']);
		expect(store.isLive()).toBe(false);
	});

	it('opens a saved game whose record breaks off as far as it can be replayed', () => {
		const store = createEmptyStore();

		store.restore(savedGame({ record: ['e2e4', 'e7e5', 'e2e4', 'd2d4'] }));

		expect(store.moves().map((move) => move.san)).toEqual(['e4', 'e5']);
		expect(store.record()).toEqual(['e2e4', 'e7e5']);
	});

	it('opens a saved game with what was explored in it and nothing open', () => {
		const store = createEmptyStore();
		const explorations = [{ at: 1, events: ['c7c5'] }];

		store.restore(savedGame({ record: ['e2e4', 'e7e5'], explorations }));

		expect(store.isExploring()).toBe(false);
		expect(store.snapshot().explorations).toEqual(explorations);

		store.toggleExploration();

		expect(store.explorations()).toEqual([...explorations, { at: 2, events: [] }]);
	});
});

describe('MatchStore against Stockfish', () => {
	const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';

	const AFTER_F3_E5 = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';

	function createStockfishStore() {
		const stockfish = {
			newGame: vi.fn(),
			chooseNotation: vi.fn((_game: UciGame, _position: ChessPosition, _elo: StockfishElo) =>
				Promise.resolve<string | undefined>('e7e5'),
			),
		};

		TestBed.configureTestingModule({
			providers: [
				MatchStore,
				{ provide: MATCH_OPPONENT, useClass: EngineOpponent },
				{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
				{ provide: StockfishOpponentService, useValue: stockfish },
			],
		});

		return { store: TestBed.inject(MatchStore), stockfish };
	}

	function sentMoves(stockfish: ReturnType<typeof createStockfishStore>['stockfish']): string[] {
		const game = stockfish.chooseNotation.mock.calls.at(-1)?.[0];

		return (game?.moves ?? []).map((move) => ChessNotation.describeLong(move));
	}

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('asks for a reply with every move played since the game started', async () => {
		const { store, stockfish } = createStockfishStore();

		begin(store, 'white', INITIAL_FEN, 'stockfish');
		store.playNotation('e4');
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);

		expect(stockfish.chooseNotation).toHaveBeenCalledTimes(1);
		expect(stockfish.chooseNotation.mock.calls[0]?.[0].start).toEqual(ChessFen.initial());
		expect(sentMoves(stockfish)).toEqual(['e2e4']);
		expect(store.moves().map((move) => move.san)).toEqual(['e4', 'e5']);

		store.playNotation('Nf3');
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);

		expect(sentMoves(stockfish)).toEqual(['e2e4', 'e7e5', 'g1f3']);
	});

	it('leaves out the moves a takeback dropped', async () => {
		const { store, stockfish } = createStockfishStore();

		begin(store, 'white', INITIAL_FEN, 'stockfish');
		store.playNotation('e4');
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);
		store.stepBackward();
		store.stepBackward();
		store.selectSquare('d2');
		store.selectSquare('d4');
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);

		expect(sentMoves(stockfish)).toEqual(['d2d4']);
	});

	it('plays its reply at the end of the line and walks back to where the player was', async () => {
		const { store } = createStockfishStore();

		begin(store, 'white', INITIAL_FEN, 'stockfish');
		store.playNotation('e4');
		store.stepBackward();
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);

		expect(store.moves().map((move) => move.san)).toEqual(['e4', 'e5']);
		expect(store.record()).toEqual(['e2e4', -1, 1, 'e7e5', -2]);
		expect(store.history()).toHaveLength(0);
	});

	it('walks no way back after a reply that ends the game', async () => {
		const { store, stockfish } = createStockfishStore();

		stockfish.chooseNotation.mockResolvedValueOnce('d8h4');
		begin(store, 'white', AFTER_F3_E5, 'stockfish');
		store.playNotation('g4');
		store.stepBackward();
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);

		expect(store.status()).toBe('checkmate');
		expect(store.record()).toEqual(['g2g4', -1, 1, 'd8h4']);
	});

	it('keeps writing its reply into the game while the player explores', async () => {
		const { store } = createStockfishStore();

		begin(store, 'white', INITIAL_FEN, 'stockfish');
		store.playNotation('e4');
		store.stepBackward();
		store.toggleExploration();
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);

		expect(store.record()).toEqual(['e2e4', -1, 1, 'e7e5', -2]);
		expect(store.explorations()).toEqual([{ at: 2, events: [] }]);
	});

	it('starts from the loaded position, not from the usual one', async () => {
		const { store, stockfish } = createStockfishStore();

		begin(store, 'black', AFTER_E4, 'stockfish');
		store.playNotation('e5');
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);

		const start = stockfish.chooseNotation.mock.calls[0]?.[0].start;

		expect(undefined === start ? undefined : ChessFen.serialize(start)).toBe(AFTER_E4);
		expect(sentMoves(stockfish)).toEqual(['e7e5']);
	});

	it('tells the engine whenever a different game begins', () => {
		const { store, stockfish } = createStockfishStore();

		begin(store, 'white', INITIAL_FEN, 'stockfish');

		expect(stockfish.newGame).toHaveBeenCalledTimes(1);

		store.playNotation('e4');
		const snapshot = store.snapshot();

		begin(store, 'black', AFTER_E4, 'stockfish');

		expect(stockfish.newGame).toHaveBeenCalledTimes(2);

		store.restore(snapshot);

		expect(stockfish.newGame).toHaveBeenCalledTimes(3);
	});

	it('drops a reply that arrives for a game that is already over', async () => {
		const answers: ((move: string | undefined) => void)[] = [];
		const { store, stockfish } = createStockfishStore();

		stockfish.chooseNotation.mockImplementationOnce(
			() =>
				new Promise<string | undefined>((resolve) => {
					answers.push(resolve);
				}),
		);

		begin(store, 'white', INITIAL_FEN, 'stockfish');
		store.playNotation('e4');
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);
		begin(store, 'white', INITIAL_FEN, 'stockfish');
		answers[0]?.('e7e5');
		await vi.advanceTimersByTimeAsync(OPPONENT_DELAY);

		expect(store.moves()).toHaveLength(0);
		expect(store.notationError()).toBeUndefined();
	});
});

describe('MatchStore face to face', () => {
	function createLocalStore(isDrawAccepted = false) {
		const opponent = {
			kind: 'local' as const,
			allowsAssistance: true,
			reply: vi.fn(() => Promise.resolve<string | undefined>(undefined)),
			offerDraw: vi.fn((_turn: OpponentTurn) => Promise.resolve(isDrawAccepted)),
		};

		TestBed.configureTestingModule({
			providers: [
				MatchStore,
				{ provide: MATCH_OPPONENT, useValue: opponent },
				{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
			],
		});

		const store = TestBed.inject(MatchStore);

		begin(store);

		return { store, opponent };
	}

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('asks nobody for a reply and lets both sides move from the board', async () => {
		const { store, opponent } = createLocalStore();

		store.selectSquare('e2');
		store.selectSquare('e4');
		await letMachineMove();

		expect(store.isOpponentThinking()).toBe(false);
		expect(store.isPlayerTurn()).toBe(true);

		store.selectSquare('e7');
		store.selectSquare('e5');
		await letMachineMove();

		expect(store.moves().map((move) => move.san)).toEqual(['e4', 'e5']);
		expect(opponent.reply).not.toHaveBeenCalled();
	});

	it('turns the pieces of whoever sits at the top of the board', () => {
		const { store } = createLocalStore();

		expect(store.upsideDownColor()).toBe('black');

		store.flipBoard();

		expect(store.upsideDownColor()).toBe('white');
	});

	it('keeps every piece upright against the machine', () => {
		const store = createStore();

		expect(store.upsideDownColor()).toBeUndefined();
	});

	it('hands the draw offer to the other side with the board as it is laid out', async () => {
		const { store, opponent } = createLocalStore();

		store.playNotation('e4');
		await store.offerDraw();

		expect(opponent.offerDraw).toHaveBeenCalledTimes(1);
		expect(opponent.offerDraw.mock.calls[0]?.[0].position.turn).toBe('black');
		expect(opponent.offerDraw.mock.calls[0]?.[0].orientation).toBe('white');
		expect(store.status()).toBe('playing');
		expect(store.isDrawDeclined()).toBe(true);
	});

	it('ends the game when the other side accepts the draw', async () => {
		const { store } = createLocalStore(true);

		await store.offerDraw();

		expect(store.status()).toBe('agreed');
	});

	it('drops an answer to a draw offer once the game has moved on', async () => {
		const { store, opponent } = createLocalStore();
		const answers: ((isAccepted: boolean) => void)[] = [];

		opponent.offerDraw.mockImplementationOnce(
			() =>
				new Promise<boolean>((resolve) => {
					answers.push(resolve);
				}),
		);

		const offer = store.offerDraw();

		store.playNotation('e4');
		answers[0]?.(true);
		await offer;

		expect(store.status()).toBe('playing');
		expect(store.isDrawDeclined()).toBe(false);
	});

	it('writes every step along the game, adding up those that go the same way', () => {
		const { store } = createLocalStore();

		store.playNotation('e4');
		store.playNotation('e5');
		store.playNotation('Nf3');
		store.stepBackward();
		store.stepBackward();
		store.stepForward();
		store.rewind();

		expect(store.record()).toEqual(['e2e4', 'e7e5', 'g1f3', -2, 1, -2]);
		expect(store.history()).toHaveLength(0);
	});

	it('plays a move inside the game right after the steps that led there', () => {
		const { store } = createLocalStore();

		store.playNotation('e4');
		store.playNotation('e5');
		store.stepBackward();
		store.stepBackward();
		store.selectSquare('d2');
		store.selectSquare('d4');

		expect(store.record()).toEqual(['e2e4', 'e7e5', -2, 'd2d4']);
		expect(store.moves().map((move) => move.san)).toEqual(['d4']);
	});

	it('opens an exploration where the record stands and writes what is done in it', () => {
		const { store } = createLocalStore();

		store.playNotation('e4');
		store.playNotation('e5');
		store.stepBackward();
		store.toggleExploration();
		store.selectSquare('c7');
		store.selectSquare('c5');
		store.stepBackward();
		store.stepBackward();
		store.selectSquare('d2');
		store.selectSquare('d4');

		expect(store.explorations()).toEqual([{ at: 3, events: ['c7c5', -2, 'd2d4'] }]);
		expect(store.record()).toEqual(['e2e4', 'e7e5', -1]);
	});

	it('adds the step after leaving an exploration to the one before it', () => {
		const { store } = createLocalStore();

		store.playNotation('e4');
		store.playNotation('e5');
		store.stepBackward();
		store.toggleExploration();
		store.toggleExploration();
		store.stepBackward();

		expect(store.record()).toEqual(['e2e4', 'e7e5', -2]);
		expect(store.explorations()).toEqual([{ at: 3, events: [] }]);
		expect(ChessRecord.cut(store.record(), 3)).toEqual(['e2e4', 'e7e5', -1]);
	});

	it('opens another exploration each time, even on the same board', () => {
		const { store } = createLocalStore();

		store.playNotation('e4');
		store.playNotation('e5');
		store.toggleExploration();
		store.selectSquare('g1');
		store.selectSquare('f3');
		store.toggleExploration();
		store.toggleExploration();

		expect(store.explorations()).toEqual([
			{ at: 2, events: ['g1f3'] },
			{ at: 2, events: [] },
		]);
	});
});

describe('MatchStore watching the game of somebody else', () => {
	function createWatchedStore(over: Partial<MatchSnapshot> = {}): MatchStore {
		TestBed.configureTestingModule({
			providers: [
				MatchStore,
				{ provide: MATCH_OPPONENT, useClass: SpectatorOpponent },
				{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
			],
		});

		const store = TestBed.inject(MatchStore);

		store.restore(savedGame({ record: ['e2e4', 'e7e5'], ...over }));

		return store;
	}

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('plays for neither side of a game that is still going', async () => {
		const store = createWatchedStore({ record: ['e2e4'] });

		store.selectSquare('e7');
		store.selectSquare('e5');
		await letMachineMove();

		expect(store.moves()).toHaveLength(1);
		expect(store.isLocked()).toBe(true);
		expect(store.isOpponentThinking()).toBe(false);
	});

	it('neither resigns it nor offers a draw in it', () => {
		const store = createWatchedStore();

		store.resign();

		expect(store.status()).toBe('playing');
		expect(store.canOfferDraw()).toBe(false);
	});

	it('opens as over a game that ended on time, with moves still to play on the board', () => {
		const store = createWatchedStore({ status: 'timeout' });

		expect(store.legalMoves()).not.toHaveLength(0);
		expect(store.status()).toBe('timeout');
		expect(store.isFinished()).toBe(true);
	});

	it('looks back and explores without writing anything in its record', () => {
		const store = createWatchedStore();

		store.stepBackward();
		store.toggleExploration();
		store.selectSquare('c7');
		store.selectSquare('c5');

		expect(store.history().map((move) => move.san)).toEqual(['e4', 'c5']);
		expect(store.record()).toEqual(['e2e4', 'e7e5']);
		expect(store.explorations()).toEqual([]);
	});
});

describe('MatchStore refereed by the server', () => {
	function createRefereedStore(playerColor: PieceColor = 'white') {
		const opponent = {
			kind: 'friend' as const,
			allowsAssistance: false,
			reply: vi.fn(() => Promise.resolve(undefined)),
			offerDraw: vi.fn(() => Promise.resolve(false)),
			played: vi.fn(),
			resign: vi.fn(),
			canPlay: vi.fn(() => true),
			canUndo: vi.fn((_color: PieceColor, _back: number) => false),
		};

		TestBed.configureTestingModule({
			providers: [
				MatchStore,
				{ provide: MATCH_OPPONENT, useValue: opponent },
				{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
			],
		});

		const store = TestBed.inject(MatchStore);

		begin(store, playerColor);

		return { store, opponent };
	}

	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
		TestBed.resetTestingModule();
	});

	it('only looks and explores until the referee is there', () => {
		const { store, opponent } = createRefereedStore();

		opponent.canPlay.mockReturnValue(false);
		store.follow(savedGame({ record: ['e2e4', 'e7e5'] }));

		expect(store.canMove()).toBe(false);
		expect(store.isLocked()).toBe(true);
		expect(store.canResign()).toBe(false);

		store.toggleExploration();

		expect(store.canMove()).toBe(true);
	});

	it('neither moves for the rival nor asks for their move', async () => {
		const { store, opponent } = createRefereedStore('black');

		store.selectSquare('e2');
		store.selectSquare('e4');
		await letMachineMove();

		expect(store.moves()).toHaveLength(0);
		expect(opponent.reply).not.toHaveBeenCalled();
	});

	it('does not play again from an earlier move', () => {
		const { store } = createRefereedStore();

		store.follow(savedGame({ record: ['e2e4', 'e7e5'] }));
		store.rewind();

		expect(store.canMove()).toBe(false);
	});

	it('drafts an undo from the own move when it can be asked for, without playing it', () => {
		const { store, opponent } = createRefereedStore();

		opponent.canUndo.mockReturnValue(true);
		store.follow(savedGame({ record: ['e2e4', 'e7e5'] }));
		store.rewind();
		store.selectSquare('d2');
		store.selectSquare('d4');

		expect(opponent.canUndo).toHaveBeenLastCalledWith('white', 2);
		expect(store.undo()?.moves.map(({ san }) => san)).toEqual(['d4']);
		expect(store.lastMove()).toMatchObject({ to: 'd4' });
		expect(store.canMove()).toBe(false);
		expect(store.record()).toEqual(['e2e4', 'e7e5']);
		expect(opponent.played).not.toHaveBeenCalled();

		store.stepBackward();

		expect(store.undo()).toBeUndefined();
		expect(store.cursor()).toBe(0);
	});

	it('steps forward when the new move is the one already played', () => {
		const { store, opponent } = createRefereedStore();

		opponent.canUndo.mockReturnValue(true);
		store.follow(savedGame({ record: ['e2e4', 'e7e5'] }));
		store.rewind();
		store.selectSquare('e2');
		store.selectSquare('e4');

		expect(store.undo()).toBeUndefined();
		expect(store.cursor()).toBe(1);
	});

	it('keeps the draft of an undo when the rival answers meanwhile', () => {
		const { store, opponent } = createRefereedStore();

		opponent.canUndo.mockReturnValue(true);
		store.follow(savedGame({ record: ['e2e4'] }));
		store.stepBackward();
		store.selectSquare('d2');
		store.selectSquare('d4');
		store.follow(savedGame({ record: ['e2e4', 'e7e5'] }));

		expect(store.moves()).toHaveLength(2);
		expect(store.lastMove()).toMatchObject({ to: 'd4' });
	});

	it('goes back to where the undo starts and waits for the answer', () => {
		const { store } = createRefereedStore('black');

		store.follow(savedGame({ record: ['e2e4'] }));
		store.follow(savedGame({ record: ['e2e4', -1] }));

		expect(store.cursor()).toBe(0);
		expect(store.isPaused()).toBe(true);

		store.stepForward();

		expect(store.canMove()).toBe(false);
	});

	it('shows the new move that waits to whoever asked for it', () => {
		const { store } = createRefereedStore();

		store.follow(savedGame({ record: ['e2e4'] }));
		store.follow(savedGame({ record: ['e2e4', -1] }), 'd2d4');

		expect(store.lastMove()).toMatchObject({ to: 'd4' });
	});

	it('plays the accepted undo in the place of the move it changes', () => {
		const { store } = createRefereedStore('black');

		store.follow(savedGame({ record: ['e2e4', -1] }));
		store.stepForward();
		store.follow(savedGame({ record: ['e2e4', -1, 'd2d4'] }));

		expect(store.moves().map(({ san }) => san)).toEqual(['d4']);
		expect(store.isLive()).toBe(true);
	});

	it('returns to the line when the undo is refused', () => {
		const { store } = createRefereedStore();

		store.follow(savedGame({ record: ['e2e4', -1] }), 'd2d4');
		store.follow(savedGame({ record: ['e2e4', -1, 1] }));

		expect(store.lastMove()).toMatchObject({ to: 'e4' });
		expect(store.isPaused()).toBe(false);
	});

	it('leaves the end of the game to the server when resigning', () => {
		const { store, opponent } = createRefereedStore();

		store.resign();

		expect(opponent.resign).toHaveBeenCalledTimes(1);
		expect(store.status()).toBe('playing');
	});

	it('hands over each move with how much of the record it knew', () => {
		const { store, opponent } = createRefereedStore();

		store.selectSquare('e2');
		store.selectSquare('e4');

		expect(opponent.played).toHaveBeenCalledTimes(1);
		expect(opponent.played.mock.calls[0]).toEqual([
			expect.objectContaining({ from: 'e2', to: 'e4' }),
			0,
		]);
	});

	it('writes no navigation in a record that both share', () => {
		const { store } = createRefereedStore('black');

		store.follow(savedGame({ record: ['e2e4'] }));
		store.selectSquare('e7');
		store.selectSquare('e5');
		store.stepBackward();
		store.follow(savedGame({ record: ['e2e4', 'e7e5', 'g1f3'] }));

		expect(store.record()).toEqual(['e2e4', 'e7e5', 'g1f3']);
		expect(store.cursor()).toBe(1);
	});

	it('writes what is explored apart, from the board where it is entered', () => {
		const { store } = createRefereedStore();

		store.follow(savedGame({ record: ['e2e4', 'e7e5', 'g1f3'] }));
		store.stepBackward();
		store.stepBackward();
		store.toggleExploration();
		store.selectSquare('c7');
		store.selectSquare('c5');

		expect(store.record()).toEqual(['e2e4', 'e7e5', 'g1f3']);
		expect(store.explorations()).toEqual([{ at: 3, events: [-2, 'c7c5'] }]);
	});

	it('counts the steps of an undo when it is entered after one', () => {
		const { store } = createRefereedStore();

		store.follow(savedGame({ record: ['e2e4', 'e7e5', -2, 2] }));
		store.toggleExploration();
		store.toggleExploration();
		store.rewind();
		store.toggleExploration();

		expect(store.explorations()).toEqual([
			{ at: 6, events: [] },
			{ at: 6, events: [-2] },
		]);
	});

	it('keeps what was explored when the record of the server takes over', () => {
		const { store } = createRefereedStore();

		store.toggleExploration();
		store.selectSquare('d2');
		store.selectSquare('d4');
		store.follow(savedGame({ record: ['e2e4', 'e7e5'] }));

		expect(store.moves()).toHaveLength(2);
		expect(store.explorations()).toEqual([{ at: 0, events: ['d2d4'] }]);
	});

	it('goes back to the record of the server when they differ, keeping the board turned', () => {
		const { store } = createRefereedStore();

		store.flipBoard();
		store.selectSquare('e2');
		store.selectSquare('e4');
		store.follow(savedGame({ record: ['d2d4', 'd7d5'] }));

		expect(store.moves().map(({ san }) => san)).toEqual(['d4', 'd5']);
		expect(store.orientation()).toBe('black');
	});

	it('ends when the server says so', () => {
		const { store } = createRefereedStore();

		store.follow(savedGame({ status: 'timeout' }));

		expect(store.status()).toBe('timeout');
		expect(store.canMove()).toBe(false);
	});
});
