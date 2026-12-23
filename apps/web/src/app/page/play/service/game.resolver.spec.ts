import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
	ActivatedRouteSnapshot,
	RedirectCommand,
	RouterStateSnapshot,
	convertToParamMap,
} from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SessionStatus } from '@app/definition/session-status.type';
import { resolveGame } from '@app/page/play/service/game.resolver';
import { SessionStore } from '@app/store/session.store';
import { gameDetail, gameRow } from '@app/testing/game.harness';
import { OpenGameUseCase, OpenedGame } from '@app/use-case/open-game.use-case';

function resolve(opened: OpenedGame | undefined) {
	const status = signal<SessionStatus>('unknown');
	const answer = vi.fn();
	const route = {
		paramMap: convertToParamMap({ uuid: 'game-1' }),
		queryParamMap: convertToParamMap({}),
	} as unknown as ActivatedRouteSnapshot;

	TestBed.configureTestingModule({
		providers: [
			{ provide: OpenGameUseCase, useValue: { execute: () => Promise.resolve(opened) } },
			{ provide: SessionStore, useValue: { status } },
		],
	});

	void Promise.resolve(
		TestBed.runInInjectionContext(() => resolveGame(route, {} as RouterStateSnapshot)),
	).then(answer);

	return { status, answer };
}

async function flush(): Promise<void> {
	await Promise.resolve();
	TestBed.tick();
	await new Promise((done) => {
		setTimeout(done, 0);
	});
	TestBed.tick();
}

describe('resolveGame', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('goes back to the games when there is nothing to open', async () => {
		const { answer } = resolve(undefined);

		await flush();

		expect(answer).toHaveBeenCalledWith(expect.any(RedirectCommand));
	});

	it('opens a game of the device without waiting for the session', async () => {
		const opened: OpenedGame = { kind: 'own', game: gameRow() };
		const { answer } = resolve(opened);

		await flush();

		expect(answer).toHaveBeenCalledWith(opened);
	});

	it('waits to know who is looking before opening a game of the server', async () => {
		const opened: OpenedGame = { kind: 'seen', game: gameDetail() };
		const { status, answer } = resolve(opened);

		await flush();

		expect(answer).not.toHaveBeenCalled();

		status.set('authenticated');
		await flush();

		expect(answer).toHaveBeenCalledWith(opened);
	});
});
