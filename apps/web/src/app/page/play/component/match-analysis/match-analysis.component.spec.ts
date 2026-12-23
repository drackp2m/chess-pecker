import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BOARD_PRESENTER } from '@app/definition/board-presenter.interface';
import { GameResult, MatchPhase } from '@app/definition/match.type';
import { DEFAULT_MOVE_SPEED } from '@app/definition/move-speed.type';
import { I18n } from '@app/i18n';
import { MatchAnalysisComponent } from '@app/page/play/component/match-analysis/match-analysis.component';
import { EngineEvaluation } from '@app/page/play/service/engine-evaluation';
import { MATCH_OPPONENT } from '@app/page/play/service/match-opponent';
import { PositionAnalysisService } from '@app/page/play/service/position-analysis.service';
import { SpectatorOpponent } from '@app/page/play/service/spectator-opponent';
import { DEFAULT_ELO } from '@app/page/play/store/match-state';
import { MatchStore } from '@app/page/play/store/match.store';
import { AnalysisPreferenceService } from '@app/service/analysis-preference.service';
import { BoardPreferenceService } from '@app/service/board-preference.service';
import { INITIAL_FEN } from '@app/testing/game.harness';
import { provideTestingI18n } from '@app/testing/i18n.harness';

const EVALUATION: EngineEvaluation = { fen: '', depth: 12, score: { unit: 'cp', value: 134 } };

interface Options {
	readonly status?: MatchPhase;
	readonly result?: GameResult | null;
	readonly isGaugeShown?: boolean;
}

function mount({ status = 'playing', result = null, isGaugeShown = true }: Options = {}) {
	const analyse = vi.fn();
	const halt = vi.fn();

	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			MatchStore,
			{ provide: BOARD_PRESENTER, useExisting: MatchStore },
			{ provide: MATCH_OPPONENT, useClass: SpectatorOpponent },
			{ provide: BoardPreferenceService, useValue: { moveSpeed: signal(DEFAULT_MOVE_SPEED) } },
			{ provide: AnalysisPreferenceService, useValue: { depth: signal(12) } },
			{
				provide: PositionAnalysisService,
				useValue: { evaluation: signal(EVALUATION), analyse, halt },
			},
		],
	});

	const store = TestBed.inject(MatchStore);

	store.restore({
		uuid: 'game-1',
		startFen: INITIAL_FEN,
		record: ['e2e4', 'e7e5'],
		explorations: [],
		playerColor: 'white',
		opponentModel: 'legacy',
		stockfishElo: DEFAULT_ELO,
		showAnalysis: undefined,
		orientation: 'white',
		status,
	});

	const fixture = TestBed.createComponent(MatchAnalysisComponent);

	fixture.componentRef.setInput('isGaugeShown', isGaugeShown);
	fixture.componentRef.setInput('result', result);
	fixture.detectChanges();

	return {
		store,
		analyse,
		halt,
		render: () => {
			fixture.detectChanges();
		},
		gauge: () =>
			(fixture.nativeElement as HTMLElement).querySelector('.gauge')?.getAttribute('aria-label'),
	};
}

function labelled(label: string): string {
	return `${I18n.match.EVALUATION}: ${label}`;
}

describe('MatchAnalysisComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('leaves the engine alone while the bar is hidden', () => {
		const { analyse, gauge } = mount({ isGaugeShown: false });

		expect(gauge()).toBeUndefined();
		expect(analyse).not.toHaveBeenCalled();
	});

	it.each([
		['resigned', '0-1', '0-1'],
		['agreed', '1/2-1/2', '½-½'],
		['timeout', '1-0', '1-0'],
	] as const)('shows the result of a %s game without the engine', (status, result, label) => {
		const { analyse, gauge } = mount({ status, result });

		expect(gauge()).toBe(labelled(label));
		expect(analyse).not.toHaveBeenCalled();
	});

	it('analyses the last move of a game still being played', () => {
		const { analyse, gauge } = mount();

		expect(gauge()).toBe(labelled('+1.3'));
		expect(analyse).toHaveBeenCalledTimes(1);
	});

	it('analyses the earlier moves of a game that is over, and stops back at the last', () => {
		const { store, analyse, halt, render, gauge } = mount({ status: 'resigned', result: '1-0' });

		store.stepBackward();
		render();

		expect(gauge()).toBe(labelled('+1.3'));
		expect(analyse).toHaveBeenCalledTimes(1);

		halt.mockClear();
		store.stepForward();
		render();

		expect(gauge()).toBe(labelled('1-0'));
		expect(analyse).toHaveBeenCalledTimes(1);
		expect(halt).toHaveBeenCalledTimes(1);
	});

	it('analyses what is explored from the last move of a game that is over', () => {
		const { store, analyse, render, gauge } = mount({ status: 'agreed', result: '1/2-1/2' });

		store.toggleExploration();
		render();

		expect(gauge()).toBe(labelled('+1.3'));
		expect(analyse).toHaveBeenCalledTimes(1);
	});
});
