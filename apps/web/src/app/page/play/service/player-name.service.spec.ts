import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AuthUser, UserRef } from '@chesspecker/api-definitions';
import { afterEach, describe, expect, it } from 'vitest';

import { GameView } from '@app/definition/lineage.type';
import { I18n } from '@app/i18n';
import { PlayerNameService } from '@app/page/play/service/player-name.service';
import { I18nService } from '@app/service/i18n.service';
import { SessionStore } from '@app/store/session.store';
import { GAME_CREATED } from '@app/testing/game.harness';

const ADA: AuthUser = { uuid: 'uuid-ada', username: 'ada', role: 'registered' };

const ADA_REF: UserRef = {
	kind: 'user',
	user: { uuid: 'uuid-ada', username: 'ada', avatar: null },
};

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

function translate(key: string, params?: { readonly white: string; readonly black: string }) {
	return undefined === params ? key : `${params.white} | ${params.black}`;
}

function createNames(user: AuthUser | null = null): PlayerNameService {
	TestBed.configureTestingModule({
		providers: [
			{ provide: I18nService, useValue: { translate } },
			{ provide: SessionStore, useValue: { user: signal(user) } },
		],
	});

	return TestBed.inject(PlayerNameService);
}

describe('PlayerNameService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('calls you whoever plays on this device', () => {
		expect(createNames().person({ kind: 'self' })).toBe(I18n.match.PLAYER_YOU);
	});

	it('gives nothing away of somebody who hides', () => {
		expect(createNames(ADA).person({ kind: 'anonymous' })).toBe(I18n.match.PLAYER_ANONYMOUS);
	});

	it('calls you the user of the session', () => {
		expect(createNames(ADA).person(ADA_REF)).toBe(I18n.match.PLAYER_YOU);
	});

	it('names any other user, with a session or without it', () => {
		expect(createNames({ ...ADA, uuid: 'uuid-bob' }).person(ADA_REF)).toBe('ada');

		TestBed.resetTestingModule();

		expect(createNames().person(ADA_REF)).toBe('ada');
	});

	it('puts each player on their side', () => {
		const game: GameView = { ...GAME, white: { kind: 'anonymous' }, black: ADA_REF };

		expect(createNames().versus(game)).toBe(`${I18n.match.PLAYER_ANONYMOUS} | ada`);
	});

	it('prefers the name written in the game to any other', () => {
		const game: GameView = { ...GAME, black: { kind: 'label', label: 'Caruana' } };

		expect(createNames().versus(game)).toBe(`${I18n.match.PLAYER_YOU} | Caruana`);
	});

	it('calls guest the other side of a game face to face', () => {
		expect(createNames().versus({ ...GAME, kind: 'local' })).toBe(
			`${I18n.match.PLAYER_YOU} | ${I18n.match.PLAYER_GUEST}`,
		);
	});

	it.each(['imported', 'friend'] as const)('has no name for a blank in a %s game', (kind) => {
		expect(createNames().versus({ ...GAME, kind })).toBe(`${I18n.match.PLAYER_YOU} | ?`);
	});

	it('names Stockfish with its strength, when it is known', () => {
		const names = createNames();
		const game: GameView = { ...GAME, opponentModel: 'stockfish' };

		expect(names.versus(game)).toBe(`${I18n.match.PLAYER_YOU} | Stockfish 18 Lite`);
		expect(names.versus({ ...game, stockfishElo: 1500 })).toBe(
			`${I18n.match.PLAYER_YOU} | Stockfish 18 Lite · 1500`,
		);
	});

	it('takes for the old engine one that is not Stockfish or was never written down', () => {
		const names = createNames();
		const legacy = `${I18n.match.PLAYER_YOU} | ${I18n.match.LEGACY_ENGINE}`;

		expect(names.versus({ ...GAME, opponentModel: 'legacy' })).toBe(legacy);
		expect(names.versus(GAME)).toBe(legacy);
	});

	it('writes the username where the screen would say you, or nothing known without one', () => {
		const names = createNames(ADA);

		expect(names.written(GAME, 'white')).toBe('ada');
		expect(names.written({ ...GAME, white: ADA_REF }, 'white')).toBe('ada');

		TestBed.resetTestingModule();

		expect(createNames().written(GAME, 'white')).toBe('?');
	});

	it('writes anybody else as the screen names them', () => {
		const names = createNames(ADA);

		expect(names.written({ ...GAME, white: { kind: 'anonymous' } }, 'white')).toBe(
			I18n.match.PLAYER_ANONYMOUS,
		);
		expect(names.written(GAME, 'black')).toBe(I18n.match.LEGACY_ENGINE);
	});
});
