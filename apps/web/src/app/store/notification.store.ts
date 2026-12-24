import { Injectable, computed, effect, inject, untracked } from '@angular/core';
import { Router } from '@angular/router';
import type { UserNotification } from '@chesspecker/api-definitions';
import { patchState, signalStore, withState } from '@ngrx/signals';

import type { TranslationRef } from '@app/definition/i18n.type';
import { Resettable } from '@app/definition/resettable.interface';
import type { NotificationAction } from '@app/definition/service/notification.interface';
import { I18n, i18nRef } from '@app/i18n';
import { ApiSdkService } from '@app/service/api-sdk.service';
import { ApiSocketService } from '@app/service/api-socket.service';
import { NotificationService } from '@app/service/notification.service';
import { QuietGameService } from '@app/service/quiet-game.service';
import { FriendStore } from '@app/store/friend.store';
import { SessionStore } from '@app/store/session.store';
import { ApiCancelledError } from '@app/util/api-cancelled-error';
import { GameEndingText } from '@app/util/game-ending-text';
import { GameUrl } from '@app/util/game-url';

const POLL_INTERVAL_MS = 2 * 60 * 1000;

/**
 * How many are announced in one go. A run of them arriving at once would bury the screen,
 * so the rest wait for the next poll instead of being swallowed.
 */
const ANNOUNCE_BATCH = 5;

interface NotificationStoreProps {
	notifications: readonly UserNotification[];
	isLoading: boolean;
}

const initialState: NotificationStoreProps = {
	notifications: [],
	isLoading: false,
};

/**
 * The account's inbox, pushed over the socket and polled only while it is down. Announcing
 * one marks it read, so the toast is not shown twice; the row stays on the server, which is
 * where a screen listing the history will read it from.
 */
@Injectable({
	providedIn: 'root',
})
export class NotificationStore
	extends signalStore({ protectedState: false }, withState(initialState))
	implements Resettable
{
	readonly unread = computed(() =>
		this.notifications().filter((notification) => null === notification.readAt),
	);

	private readonly apiSdk = inject(ApiSdkService);
	private readonly apiSocket = inject(ApiSocketService);
	private readonly notificationService = inject(NotificationService);
	private readonly quietGame = inject(QuietGameService);
	private readonly sessionStore = inject(SessionStore);
	private readonly friendStore = inject(FriendStore);
	private readonly router = inject(Router);

	private readonly announced = new Set<string>();

	private ticker: ReturnType<typeof setInterval> | undefined;
	private isPollQueued = false;

	constructor() {
		super();

		this.watchTransport();
		this.watchSocket();
		this.watchVisibility();
		this.watchQuiet();
	}

	reset(): void {
		this.stopPolling();
		this.isPollQueued = false;
		this.announced.clear();
		patchState(this, initialState);
	}

	async poll(): Promise<void> {
		if (!this.sessionStore.isAuthenticated()) {
			return;
		}

		if (this.isLoading()) {
			this.isPollQueued = true;

			return;
		}

		patchState(this, { isLoading: true });

		try {
			// The poll runs off the router's own navigations: a page change is not a reason to
			// drop the answer on the floor.
			const notifications = await this.apiSdk.GET.notification('', { cancellable: false });

			patchState(this, { notifications });
			await this.announce(notifications);
		} catch (error: unknown) {
			// Silent on purpose: a poll that could not go out is not something to interrupt
			// anybody with, and the next one is two minutes away.
			if (!ApiCancelledError.is(error)) {
				console.error('Could not read the notifications', error);
			}
		} finally {
			patchState(this, { isLoading: false });
			this.pollQueued();
		}
	}

	/**
	 * Polling belongs to the session: nothing goes out while nobody is signed in. Only the
	 * session and the socket are watched — the poll runs inside `untracked`, or the effect
	 * would come to depend on the very flags that poll writes and fire itself forever.
	 */
	private watchTransport(): void {
		effect(() => {
			const isAuthenticated = this.sessionStore.isAuthenticated();
			const isConnected = this.apiSocket.isConnected();

			untracked(() => {
				this.follow(isAuthenticated, isConnected);
			});
		});
	}

	private follow(isAuthenticated: boolean, isConnected: boolean): void {
		if (!isAuthenticated) {
			this.reset();

			return;
		}

		if (isConnected) {
			this.stopPolling();
		} else {
			this.startPolling();
		}

		void this.poll();
	}

	private watchSocket(): void {
		this.apiSocket.on('notification:new', (notification) => {
			void this.receive(notification);
		});
	}

	private async receive(notification: UserNotification): Promise<void> {
		if (!this.sessionStore.isAuthenticated()) {
			return;
		}

		patchState(this, ({ notifications }) => ({
			notifications: [
				notification,
				...notifications.filter((known) => known.uuid !== notification.uuid),
			],
		}));
		await this.announce([notification]);
	}

	private pollQueued(): void {
		if (!this.isPollQueued) {
			return;
		}

		this.isPollQueued = false;
		void this.poll();
	}

	/**
	 * A backgrounded tab keeps its timer but is throttled to a crawl, so coming back is
	 * worth a poll of its own rather than waiting out whatever is left of the interval.
	 */
	private watchVisibility(): void {
		document.addEventListener('visibilitychange', () => {
			if ('visible' === document.visibilityState) {
				void this.poll();
			}
		});
	}

	private watchQuiet(): void {
		let wasQuiet = false;

		effect(() => {
			const isQuiet = this.quietGame.isQuiet();

			if (wasQuiet && !isQuiet) {
				void untracked(() => this.poll());
			}

			wasQuiet = isQuiet;
		});
	}

	private startPolling(): void {
		if (undefined !== this.ticker) {
			return;
		}

		this.ticker = setInterval(() => {
			void this.poll();
		}, POLL_INTERVAL_MS);
	}

	private stopPolling(): void {
		if (undefined === this.ticker) {
			return;
		}

		clearInterval(this.ticker);
		this.ticker = undefined;
	}

	/** Oldest first, so the newest is the one left on screen when they pile up. */
	private async announce(notifications: readonly UserNotification[]): Promise<void> {
		if (this.quietGame.isQuiet()) {
			return;
		}

		const fresh = notifications
			.filter((notification) => null === notification.readAt)
			.filter((notification) => !this.announced.has(notification.uuid))
			.slice(0, ANNOUNCE_BATCH)
			.reverse();

		if (0 === fresh.length) {
			return;
		}

		for (const notification of fresh) {
			this.announced.add(notification.uuid);

			if (!this.isInFront(notification)) {
				this.notificationService.notify(
					describeNotification(notification),
					this.optionsOf(notification),
				);
			}
		}

		if (fresh.some(({ type }) => 'friend-request-accepted' === type)) {
			this.refreshFriends();
		}

		await this.markAsRead(fresh);
	}

	private async markAsRead(notifications: readonly UserNotification[]): Promise<void> {
		try {
			const uuids = notifications.map((notification) => notification.uuid);

			await this.apiSdk.POST.notification('/read', { params: { uuids } });
		} catch (error: unknown) {
			console.error('Could not mark the notifications as read', error);
		}
	}

	private refreshFriends(): void {
		if (this.friendStore.isLoaded()) {
			void this.friendStore.refresh();
		}
	}

	private isInFront({ type, gameUuid }: UserNotification): boolean {
		return 'game-over' === type && null !== gameUuid && GameUrl.isOpen(this.router.url, gameUuid);
	}

	private optionsOf(notification: UserNotification): {
		isMutable: boolean;
		action?: NotificationAction;
	} {
		const action = this.actionOf(notification);

		return { isMutable: true, ...(undefined === action ? {} : { action }) };
	}

	private actionOf({ type, actor, gameUuid }: UserNotification): NotificationAction | undefined {
		switch (type) {
			case 'game-invitation':
				return this.linkTo('/play', i18nRef(I18n.common.INVITATION_VIEW));
			case 'friend-request':
				return this.linkTo('/profile/friends', i18nRef(I18n.common.FRIEND_REQUEST_VIEW));
			case 'friend-request-accepted':
				return null === actor
					? undefined
					: this.linkTo(profileUrl(actor.username), i18nRef(I18n.common.FRIEND_REQUEST_VIEW));
			case 'game-invitation-accepted':
				return null === gameUuid
					? undefined
					: this.linkTo(GameUrl.of(gameUuid), i18nRef(I18n.common.INVITATION_PLAY));
			case 'game-over':
				return null === gameUuid
					? undefined
					: this.linkTo(GameUrl.of(gameUuid), i18nRef(I18n.common.GAME_NEWS_VIEW));
			default:
				return undefined;
		}
	}

	private linkTo(url: string, label: TranslationRef): NotificationAction {
		return {
			label,
			callback: () => {
				void this.router.navigateByUrl(url);
			},
		};
	}
}

function profileUrl(username: string): string {
	return `/profile/users/${encodeURIComponent(username)}`;
}

function describeNotification(notification: UserNotification): TranslationRef {
	const username = notification.actor?.username ?? '';

	switch (notification.type) {
		case 'puzzle-share-received':
			return i18nRef(I18n.common.SHARE_CHALLENGE_RECEIVED, { username });
		case 'puzzle-share-solved':
			return i18nRef(I18n.common.SHARE_CHALLENGE_SOLVED, { username });
		case 'game-invitation':
			return i18nRef(I18n.common.INVITATION_RECEIVED, { username });
		case 'game-invitation-accepted':
			return i18nRef(I18n.common.INVITATION_ACCEPTED, { username });
		case 'game-over':
			return GameEndingText.of(notification.ending, username);
		case 'friend-request':
			return i18nRef(I18n.common.FRIEND_REQUEST_RECEIVED, { username });
		case 'friend-request-accepted':
			return i18nRef(I18n.common.FRIEND_REQUEST_ACCEPTED, { username });
	}
}
