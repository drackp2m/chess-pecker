import { Injectable, inject } from '@angular/core';
import type {
	FriendRequests,
	FriendUser,
	Friendship,
	PublicUser,
	UserBlock,
} from '@chesspecker/api-definitions';
import { patchState, signalStore, withState } from '@ngrx/signals';

import type { TranslationRef } from '@app/definition/i18n.type';
import { Syncable } from '@app/definition/syncable.interface';
import { I18n, i18nRef } from '@app/i18n';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { NO_SYNC_STATE, withSyncState } from '@app/store/feature/with-sync-state';
import { FriendStore } from '@app/store/friend.store';
import { UserDirectoryStore } from '@app/store/user-directory.store';
import { ApiCancelledError } from '@app/util/api-cancelled-error';
import { HttpError } from '@app/util/http-error';

interface ProfileStoreProps {
	received: readonly Friendship[];
	sent: readonly Friendship[];
	blocked: readonly UserBlock[];
	matches: readonly PublicUser[];
	/** The term `matches` answers to, so the list can be labelled and cleared. */
	searchTerm: string;
	isSearching: boolean;
	notice: TranslationRef | null;
}

const initialState: ProfileStoreProps = {
	received: [],
	sent: [],
	blocked: [],
	matches: [],
	searchTerm: '',
	isSearching: false,
	notice: null,
};

@Injectable({
	providedIn: 'root',
})
export class ProfileStore
	extends signalStore({ protectedState: false }, withState(initialState), withSyncState())
	implements Syncable
{
	private readonly apiSdk = inject(ApiSdkService);
	private readonly friendStore = inject(FriendStore);
	private readonly directory = inject(UserDirectoryStore);

	readonly friends = this.friendStore.friends;

	reset(): void {
		patchState(this, initialState, NO_SYNC_STATE);
	}

	async load(): Promise<void> {
		patchState(this, { isLoading: true, error: null });
		await this.whenReady();

		try {
			await this.read();
			patchState(this, { isLoading: false });
		} catch (error) {
			patchState(this, {
				isLoading: false,
				...(ApiCancelledError.is(error)
					? {}
					: { error: HttpError.toRef(error, i18nRef(I18n.profile.LOAD_ERROR)) }),
			});
		}
	}

	async refresh(): Promise<void> {
		try {
			await this.read();
		} catch (error: unknown) {
			if (!ApiCancelledError.is(error)) {
				console.error('Could not refresh the friend lists', error);
			}
		}
	}

	/** Looks a username up by prefix, so a request goes to someone who exists. */
	async search(term: string): Promise<void> {
		const username = term.trim();

		if ('' === username) {
			patchState(this, { matches: [], searchTerm: '' });

			return;
		}

		patchState(this, { isSearching: true, error: null, notice: null });

		try {
			const matches = await this.apiSdk.GET.user('', { query: { username } });

			this.directory.remember(matches);
			patchState(this, { matches, searchTerm: username, isSearching: false });
		} catch (error) {
			// The term is dropped along with the results: a failed search is not an empty
			// one, and "nobody is called that" would be the wrong thing to read.
			patchState(this, {
				matches: [],
				searchTerm: '',
				isSearching: false,
				...(ApiCancelledError.is(error)
					? {}
					: { error: HttpError.toRef(error, i18nRef(I18n.profile.SEARCH_ERROR)) }),
			});
		}
	}

	clearSearch(): void {
		patchState(this, { matches: [], searchTerm: '' });
	}

	async sendRequest(username: string): Promise<boolean> {
		const sent = await this.mutate(
			async () => {
				await this.apiSdk.POST.friendship('/request', { params: { username } });
			},
			i18nRef(I18n.profile.REQUEST_SENT_TO, { username }),
			i18nRef(I18n.profile.SEND_ERROR),
		);

		if (sent) {
			patchState(this, { matches: [], searchTerm: '' });
		}

		return sent;
	}

	async accept(uuid: string): Promise<boolean> {
		return this.mutate(
			async () => {
				await this.apiSdk.PATCH.friendship('/:uuid/accept', { path: { uuid } });
			},
			i18nRef(I18n.profile.REQUEST_ACCEPTED),
			i18nRef(I18n.profile.ACCEPT_ERROR),
		);
	}

	async decline(uuid: string): Promise<boolean> {
		return this.mutate(
			async () => {
				await this.apiSdk.PATCH.friendship('/:uuid/decline', { path: { uuid } });
			},
			i18nRef(I18n.profile.REQUEST_DECLINED),
			i18nRef(I18n.profile.DECLINE_ERROR),
		);
	}

	/** Cancels a request that is still waiting for an answer. */
	async remove(uuid: string): Promise<boolean> {
		return this.mutate(
			async () => {
				await this.apiSdk.DELETE.friendship('/:uuid', { path: { uuid } });
			},
			i18nRef(I18n.profile.REMOVED),
			i18nRef(I18n.profile.REMOVE_ERROR),
		);
	}

	/** Undoes a friendship, which the API identifies by the other person. */
	async unfriend(user: FriendUser): Promise<boolean> {
		return this.mutate(
			async () => {
				await this.apiSdk.DELETE.friendship('/user/:uuid', { path: { uuid: user.uuid } });
			},
			i18nRef(I18n.profile.NO_LONGER_FRIEND, { username: user.username }),
			i18nRef(I18n.profile.UNFRIEND_ERROR),
		);
	}

	async block(username: string): Promise<boolean> {
		return this.mutate(
			async () => {
				await this.apiSdk.POST.userBlock('', { params: { username } });
			},
			i18nRef(I18n.profile.USER_BLOCKED, { username }),
			i18nRef(I18n.profile.BLOCK_ERROR),
		);
	}

	async unblock(uuid: string): Promise<boolean> {
		return this.mutate(
			async () => {
				await this.apiSdk.DELETE.userBlock('/:uuid', { path: { uuid } });
			},
			i18nRef(I18n.profile.UNBLOCKED),
			i18nRef(I18n.profile.UNBLOCK_ERROR),
		);
	}

	clearFeedback(): void {
		patchState(this, { error: null, notice: null });
	}

	private async read(): Promise<void> {
		const [friends, requests, blocked] = await Promise.all([
			this.apiSdk.GET.friendship(''),
			this.apiSdk.GET.friendship('/request'),
			this.apiSdk.GET.userBlock(''),
		]);

		this.friendStore.replace(friends);
		this.rememberAvatars(friends, requests, blocked);
		patchState(this, { received: requests.received, sent: requests.sent, blocked });
	}

	private rememberAvatars(
		friends: readonly FriendUser[],
		requests: FriendRequests,
		blocked: readonly UserBlock[],
	): void {
		this.directory.remember([
			...friends,
			...requests.received.map((request) => request.requester),
			...requests.sent.map((request) => request.addressee),
			...blocked.map((entry) => entry.blocked),
		]);
	}

	/**
	 * Every write is followed by a reload: the endpoints answer with the row they
	 * touched, but a friendship moving between lists changes three of them at once.
	 */
	private async mutate(
		action: () => Promise<void>,
		notice: TranslationRef,
		fallback: TranslationRef,
	): Promise<boolean> {
		patchState(this, { isSubmitting: true, error: null, notice: null });

		try {
			await action();
		} catch (error) {
			patchState(this, { isSubmitting: false, error: HttpError.toRef(error, fallback) });

			return false;
		}

		await this.load();
		patchState(this, { isSubmitting: false, notice });

		return true;
	}
}
