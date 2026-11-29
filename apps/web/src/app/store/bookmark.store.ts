import { Injectable, computed, effect, inject } from '@angular/core';
import type { PuzzleBookmarkType } from '@chesspecker/api-definitions';
import { patchState, signalStore, type, withState } from '@ngrx/signals';
import {
	entityConfig,
	removeAllEntities,
	removeEntity,
	setAllEntities,
	setEntity,
	withEntities,
} from '@ngrx/signals/entities';

import type { TranslationRef } from '@app/definition/i18n.type';
import { Resettable } from '@app/definition/resettable.interface';
import { I18n, i18nRef } from '@app/i18n';
import { BookmarkRow } from '@app/repository/definition/bookmark-schema.interface';
import { NotificationService } from '@app/service/notification.service';
import { SessionStore } from '@app/store/session.store';
import { DeletePuzzleBookmarkUseCase } from '@app/use-case/delete-puzzle-bookmark.use-case';
import { ListBookmarksUseCase } from '@app/use-case/list-bookmarks.use-case';
import { PullBookmarksUseCase } from '@app/use-case/sync/pull-bookmarks.use-case';
import { UpsertPuzzleBookmarkUseCase } from '@app/use-case/upsert-puzzle-bookmark.use-case';

interface BookmarkStoreProps {
	isLoading: boolean;
	error: TranslationRef | null;
}

const initialState: BookmarkStoreProps = {
	isLoading: false,
	error: null,
};

const LOAD_ERROR_MESSAGE = i18nRef(I18n.common.BOOKMARK_LOAD_ERROR);
const SAVE_ERROR_MESSAGE = i18nRef(I18n.common.BOOKMARK_SAVE_ERROR);

const bookmarkConfig = entityConfig({
	entity: type<BookmarkRow>(),
	collection: 'bookmark',
	selectId: (bookmark) => bookmark.lichessId,
});

/**
 * Which list each exercise is filed under. The rows are the device's, and the account is
 * pulled into them whenever a session opens: a bookmark never waits for the network.
 */
@Injectable({
	providedIn: 'root',
})
export class BookmarkStore
	extends signalStore(
		{ protectedState: false },
		withState(initialState),
		withEntities(bookmarkConfig),
	)
	implements Resettable
{
	private readonly listBookmarksUseCase = inject(ListBookmarksUseCase);
	private readonly upsertPuzzleBookmarkUseCase = inject(UpsertPuzzleBookmarkUseCase);
	private readonly deletePuzzleBookmarkUseCase = inject(DeletePuzzleBookmarkUseCase);
	private readonly pullBookmarksUseCase = inject(PullBookmarksUseCase);
	private readonly sessionStore = inject(SessionStore);
	private readonly notificationService = inject(NotificationService);

	private readonly byPuzzle = computed(
		() => new Map(this.bookmarkEntities().map((row) => [row.lichessId, row])),
	);

	/** What the device held, so a pull never lands on top of a load that has not arrived. */
	private readonly loaded: Promise<void> = this.load();

	constructor() {
		super();

		this.watchSession();
	}

	/** The list an exercise is filed under, or nothing at all if it is not filed. */
	typeOf(lichessId: string): PuzzleBookmarkType | undefined {
		return this.byPuzzle().get(lichessId)?.type;
	}

	async file(lichessId: string, type: PuzzleBookmarkType, attemptUuid?: string): Promise<void> {
		try {
			const saved = await this.upsertPuzzleBookmarkUseCase.execute(
				lichessId,
				this.byPuzzle().get(lichessId),
				type,
				attemptUuid,
			);

			patchState(this, setEntity(saved, bookmarkConfig), { error: null });
		} catch (error: unknown) {
			this.report(`Could not file the \`${lichessId}\` exercise`, error, SAVE_ERROR_MESSAGE);
		}
	}

	async unfile(lichessId: string, attemptUuid?: string): Promise<void> {
		const current = this.byPuzzle().get(lichessId);

		if (undefined === current) {
			return;
		}

		try {
			await this.deletePuzzleBookmarkUseCase.execute(current, attemptUuid);

			patchState(this, removeEntity(lichessId, bookmarkConfig), { error: null });
		} catch (error: unknown) {
			this.report(`Could not unfile the \`${lichessId}\` exercise`, error, SAVE_ERROR_MESSAGE);
		}
	}

	async ready(): Promise<void> {
		await this.loaded;
	}

	reset(): void {
		patchState(this, initialState, removeAllEntities(bookmarkConfig));
	}

	private async load(): Promise<void> {
		patchState(this, { isLoading: true });

		try {
			patchState(
				this,
				setAllEntities(live(await this.listBookmarksUseCase.execute()), bookmarkConfig),
			);
		} catch (error: unknown) {
			this.report('Could not load the stored bookmarks', error, LOAD_ERROR_MESSAGE);
		} finally {
			patchState(this, { isLoading: false });
		}
	}

	/**
	 * The account's lists come down on the first session of the run and after every later
	 * one: what the device filed while logged out goes up in the same pass.
	 */
	private watchSession(): void {
		let isPulled = false;

		effect(() => {
			if (!this.sessionStore.isAuthenticated()) {
				isPulled = false;

				return;
			}

			if (!isPulled) {
				isPulled = true;
				void this.pull();
			}
		});
	}

	private async pull(): Promise<void> {
		try {
			await this.loaded;

			const { rows } = await this.pullBookmarksUseCase.execute();

			patchState(this, setAllEntities(live(rows), bookmarkConfig));
		} catch (error: unknown) {
			// Silent on purpose: the device already answers with what it holds, and saying
			// the lists could not be brought down would be noise on every flaky trip.
			console.error('Could not pull the stored bookmarks', error);
		}
	}

	private report(message: string, error: unknown, notice: TranslationRef): void {
		console.error(message, error);

		this.notificationService.notify(notice);
		patchState(this, { error: notice });
	}
}

function live(rows: readonly BookmarkRow[]): BookmarkRow[] {
	return rows.filter((row) => undefined === row.removedAt);
}
