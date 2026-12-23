import { APP_BASE_HREF } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GameView, LineagePath, LineageRef, PositionView } from '@app/definition/lineage.type';
import { I18n } from '@app/i18n';
import { LineagePathComponent } from '@app/page/play/component/lineage-path/lineage-path.component';
import { LanguageService } from '@app/service/language.service';
import { SessionStore } from '@app/store/session.store';
import { AFTER_E4_E5, GAME_CREATED, GAME_UPDATED } from '@app/testing/game.harness';
import { provideTestingI18n } from '@app/testing/i18n.harness';
import { GetLineageUseCase } from '@app/use-case/get-lineage.use-case';

const GAME: GameView = {
	entity: 'game',
	uuid: 'game-1',
	createdAt: GAME_CREATED,
	kind: 'engine',
	white: { kind: 'self' },
	black: { kind: 'label', label: null },
	status: 'playing',
	result: null,
	moveCount: 2,
};

const POSITION: PositionView = {
	entity: 'position',
	uuid: 'position-1',
	createdAt: GAME_UPDATED,
	fen: AFTER_E4_E5,
	owner: { kind: 'self' },
	isLinked: true,
	isExplored: false,
};

const UNLINKED: PositionView = { ...POSITION, uuid: 'position-0', isLinked: false };

const NOTES = [
	I18n.match.LINEAGE_CUT,
	I18n.match.LINEAGE_MORE,
	I18n.match.LINEAGE_SOURCE_GONE,
	I18n.match.POSITION_UNLINKED,
];

function pathOf(steps: LineagePath['steps'], over: Partial<LineagePath> = {}): LineagePath {
	return { steps, isCut: false, hasMore: false, ...over };
}

async function render(answer: () => Promise<LineagePath>, start?: LineageRef) {
	const { entity, uuid, via } = start ?? { entity: 'position', uuid: 'position-1' };
	const execute = vi.fn((_start: LineageRef) => answer());

	TestBed.configureTestingModule({
		providers: [
			provideTestingI18n(),
			provideRouter([]),
			{ provide: APP_BASE_HREF, useValue: '/' },
			{ provide: SessionStore, useValue: { user: signal(null) } },
			{ provide: LanguageService, useValue: { selectedLanguage: signal('es-ES') } },
			{ provide: GetLineageUseCase, useValue: { execute } },
		],
	});

	const fixture = TestBed.createComponent(LineagePathComponent);

	fixture.componentRef.setInput('entity', entity);
	fixture.componentRef.setInput('uuid', uuid);
	fixture.componentRef.setInput('via', via);
	fixture.detectChanges();

	await new Promise((resolve) => {
		setTimeout(resolve);
	});

	fixture.detectChanges();

	const element = fixture.nativeElement as HTMLElement;
	const text = element.textContent;

	return {
		execute,
		element,
		text,
		links: [...element.querySelectorAll('a')],
		notes: NOTES.filter((note) => text.includes(note)),
	};
}

describe('LineagePathComponent', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('says the path could not be loaded when it cannot even be read here', async () => {
		const { links, notes } = await render(() => Promise.reject(new Error('blocked')));

		expect(links).toHaveLength(0);
		expect(notes).toEqual([I18n.match.LINEAGE_CUT]);
	});

	it('shows the stretch there is and says the rest is missing', async () => {
		const older: PositionView = { ...POSITION, uuid: 'position-2' };
		const path = pathOf([POSITION, GAME, older], { isCut: true });
		const { links, notes } = await render(() => Promise.resolve(path));

		expect(links).toHaveLength(3);
		expect(notes).toEqual([I18n.match.LINEAGE_CUT]);
	});

	it('says there is more than what it shows', async () => {
		const path = pathOf([GAME, POSITION], { hasMore: true });
		const { notes } = await render(() => Promise.resolve(path));

		expect(notes).toEqual([I18n.match.LINEAGE_MORE]);
	});

	it('shows nothing for a game with nothing behind it', async () => {
		const { element } = await render(() => Promise.resolve(pathOf([GAME])));

		expect(element.querySelector('section')).toBeNull();
	});

	it.each([
		['alone', [POSITION], 0],
		['at the end of the path', [GAME, POSITION], 2],
	])('says the game of a position is gone, %s', async (_place, steps, count) => {
		const { links, notes } = await render(() => Promise.resolve(pathOf(steps)));

		expect(links).toHaveLength(count);
		expect(notes).toEqual([I18n.match.LINEAGE_SOURCE_GONE]);
	});

	it('says a position alone was never linked', async () => {
		const { links, notes } = await render(() => Promise.resolve(pathOf([UNLINKED])));

		expect(links).toHaveLength(0);
		expect(notes).toEqual([I18n.match.POSITION_UNLINKED]);
	});

	it('adds nothing when the path begins in a position with no game', async () => {
		const { links, notes } = await render(() => Promise.resolve(pathOf([GAME, UNLINKED])));

		expect(links).toHaveLength(2);
		expect(notes).toEqual([]);
	});

	it('links each step, through the one it was reached by if it needs it', async () => {
		const friendGame: GameView = { ...GAME, uuid: 'friend-game', via: 'position-0' };
		const path = pathOf([POSITION, GAME, UNLINKED, friendGame]);
		const { links } = await render(() => Promise.resolve(path));

		expect(links.map((link) => link.getAttribute('href'))).toEqual([
			'/play/positions/position-1',
			'/play/game/game-1',
			'/play/positions/position-0',
			'/play/game/friend-game?via=position-0',
		]);
	});

	it('marks only the first step as the page it is on', async () => {
		const { links } = await render(() => Promise.resolve(pathOf([POSITION, GAME])));

		expect(links.map((link) => link.getAttribute('aria-current'))).toEqual(['page', null]);
	});

	it('gives a position its title, or says it has none', async () => {
		const titled: PositionView = { ...POSITION, title: 'Italiana' };
		const { links } = await render(() => Promise.resolve(pathOf([titled, GAME, UNLINKED])));

		expect(links[0]?.textContent).toContain('Italiana');
		expect(links[0]?.textContent).not.toContain(I18n.match.POSITION_UNTITLED);
		expect(links[2]?.textContent).toContain(I18n.match.POSITION_UNTITLED);
	});

	it('warns about the positions that were reached exploring', async () => {
		const explored: PositionView = { ...POSITION, isExplored: true };
		const { links } = await render(() => Promise.resolve(pathOf([explored, GAME, UNLINKED])));

		expect(links[0]?.textContent).toContain(I18n.match.POSITION_EXPLORED);
		expect(links[2]?.textContent).not.toContain(I18n.match.POSITION_EXPLORED);
	});

	it('asks for the path with the link the page was opened through, if there was one', async () => {
		const answer = () => Promise.resolve(pathOf([GAME]));
		const direct = await render(answer, { entity: 'game', uuid: 'game-1' });

		expect(direct.execute.mock.calls[0]?.[0]).toStrictEqual({ entity: 'game', uuid: 'game-1' });

		TestBed.resetTestingModule();

		const start: LineageRef = { entity: 'game', uuid: 'game-1', via: 'position-9' };
		const through = await render(answer, start);

		expect(through.execute.mock.calls[0]?.[0]).toStrictEqual(start);
	});
});
