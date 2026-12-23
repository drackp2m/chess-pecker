import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { TranslationRef } from '@app/definition/i18n.type';
import { NotificationAction } from '@app/definition/service/notification.interface';
import { I18n, i18nRef } from '@app/i18n';
import {
	SavePositionChoice,
	SavePositionModalComponent,
} from '@app/page/play/component/save-position-modal/save-position-modal.component';
import { PositionSaverService, ShownPosition } from '@app/page/play/service/position-saver.service';
import { PositionRow } from '@app/repository/definition/position-schema.interface';
import { NotificationService } from '@app/service/notification.service';
import { ModalStore } from '@app/store/modal.store';
import { SyncStore } from '@app/store/sync.store';
import { AFTER_E4_E5, positionRow } from '@app/testing/game.harness';
import { PositionDraft, SavePositionUseCase } from '@app/use-case/save-position.use-case';

const CHOICE: SavePositionChoice = { title: 'Siciliana', isLinked: true, visibility: 'nobody' };

const SHOWN: ShownPosition = {
	fen: AFTER_E4_E5,
	source: { gameUuid: 'game-1', at: 1, moves: ['c7c5'], via: 'position-9' },
};

interface Options {
	readonly choice?: SavePositionChoice | null;
	readonly save?: () => Promise<PositionRow>;
}

function createSaver({ choice = CHOICE, save }: Options = {}) {
	const modal = { setInput: vi.fn(), instance: { onClose$: of(choice) } };
	const open = vi.fn(() => Promise.resolve(modal));
	const execute = vi.fn((_draft: PositionDraft) => save?.() ?? Promise.resolve(positionRow()));
	const notify = vi.fn(
		(_message: TranslationRef, _options?: { readonly action: NotificationAction }) => 'notice-1',
	);
	const push = vi.fn(() => Promise.resolve());
	const navigateByUrl = vi.fn(() => Promise.resolve(true));

	TestBed.configureTestingModule({
		providers: [
			{ provide: ModalStore, useValue: { open } },
			{ provide: SavePositionUseCase, useValue: { execute } },
			{ provide: NotificationService, useValue: { notify } },
			{ provide: SyncStore, useValue: { push } },
			{ provide: Router, useValue: { navigateByUrl } },
		],
	});

	const saver = TestBed.inject(PositionSaverService);

	return { saver, modal, open, execute, notify, push, navigateByUrl };
}

describe('PositionSaverService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('tells the modal there is no game to link to', async () => {
		const { saver, modal, open } = createSaver();

		await saver.ask({ fen: AFTER_E4_E5 });

		expect(open).toHaveBeenCalledWith(SavePositionModalComponent);
		expect(modal.setInput).toHaveBeenCalledWith('hasSource', false);
		expect(modal.setInput).toHaveBeenCalledWith('isExplored', false);
	});

	it.each([
		[[], false],
		[['c7c5'], true],
	])('tells the modal about the game and the moves explored in it: %j', async (moves, explored) => {
		const { saver, modal } = createSaver();

		await saver.ask({ fen: AFTER_E4_E5, source: { gameUuid: 'game-1', at: 1, moves } });

		expect(modal.setInput).toHaveBeenCalledWith('hasSource', true);
		expect(modal.setInput).toHaveBeenCalledWith('isExplored', explored);
	});

	it('does nothing at all when the modal is cancelled', async () => {
		const { saver, execute, notify, push } = createSaver({ choice: null });

		await saver.ask(SHOWN);

		expect(execute).not.toHaveBeenCalled();
		expect(notify).not.toHaveBeenCalled();
		expect(push).not.toHaveBeenCalled();
	});

	it('says so and sends nothing up when the position cannot be saved', async () => {
		const { saver, notify, push } = createSaver({
			save: () => Promise.reject(new Error('quota exceeded')),
		});

		await expect(saver.ask(SHOWN)).resolves.toBeUndefined();

		expect(notify.mock.calls).toEqual([[i18nRef(I18n.match.POSITION_SAVE_ERROR)]]);
		expect(push).not.toHaveBeenCalled();
	});

	it('saves without the game when it was unlinked', async () => {
		const { saver, execute } = createSaver({ choice: { ...CHOICE, isLinked: false } });

		await saver.ask(SHOWN);

		expect(execute.mock.calls[0]?.[0]).toStrictEqual({
			fen: AFTER_E4_E5,
			title: 'Siciliana',
			visibility: 'nobody',
		});
	});

	it('saves without a game when there was none, even if the link was wanted', async () => {
		const { saver, execute } = createSaver();

		await saver.ask({ fen: AFTER_E4_E5 });

		expect(execute.mock.calls[0]?.[0]).not.toHaveProperty('source');
	});

	it('saves the position with its game and sends it up', async () => {
		const { saver, execute, push } = createSaver();

		await saver.ask(SHOWN);

		expect(execute.mock.calls).toEqual([
			[{ fen: AFTER_E4_E5, title: 'Siciliana', visibility: 'nobody', source: SHOWN.source }],
		]);
		expect(push).toHaveBeenCalledTimes(1);
	});

	it('offers to open the position it has just saved', async () => {
		const { saver, notify, navigateByUrl } = createSaver();

		await saver.ask(SHOWN);

		const [message, options] = notify.mock.calls[0] ?? [];

		expect(message).toEqual(i18nRef(I18n.match.POSITION_SAVED));
		expect(options?.action.label).toEqual(i18nRef(I18n.match.VIEW_POSITION));
		expect(navigateByUrl).not.toHaveBeenCalled();

		options?.action.callback();

		expect(navigateByUrl).toHaveBeenCalledWith('/play/positions/position-1');
	});
});
