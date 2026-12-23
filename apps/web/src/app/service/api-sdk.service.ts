import {
	HttpClient,
	HttpErrorResponse,
	HttpHeaders,
	HttpParams,
	HttpStatusCode,
} from '@angular/common/http';
import { Injectable, WritableSignal, computed, inject, signal } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { SYNC_SCHEMA_HEADER, SYNC_SCHEMA_VERSION } from '@chesspecker/api-definitions';
import type {
	ApiEndpointMap,
	ApiModule,
	ApiVerb,
	AuthGetRoutes,
	AuthPostRoutes,
	FriendshipDeleteRoutes,
	FriendshipGetRoutes,
	FriendshipPatchRoutes,
	FriendshipPostRoutes,
	GameGetRoutes,
	GameInvitationDeleteRoutes,
	GameInvitationGetRoutes,
	GameInvitationPatchRoutes,
	GameInvitationPostRoutes,
	GamePatchRoutes,
	LiveGameGetRoutes,
	NotificationGetRoutes,
	NotificationPostRoutes,
	PositionGetRoutes,
	PuzzleBookmarkDeleteRoutes,
	PuzzleBookmarkGetRoutes,
	PuzzleBookmarkPutRoutes,
	PuzzleGetRoutes,
	PuzzlePostRoutes,
	PuzzleShareGetRoutes,
	PuzzleSharePostRoutes,
	SyncGetRoutes,
	SyncPostRoutes,
	TrainingGetRoutes,
	UserBlockDeleteRoutes,
	UserBlockGetRoutes,
	UserBlockPostRoutes,
	UserGetRoutes,
	UserPatchRoutes,
	UserSettingDeleteRoutes,
	UserSettingGetRoutes,
	UserSettingPutRoutes,
} from '@chesspecker/api-definitions';
import {
	EmptyError,
	Observable,
	filter,
	firstValueFrom,
	takeUntil,
	throwError,
	timeout,
} from 'rxjs';

import { ApiPolicy } from '@app/definition/api-policy.constant';
import { ApiCallOptions, ApiCaller } from '@app/definition/api-sdk.type';
import { API_BASE_URL } from '@app/definition/api.constant';
import { ConnectionStore } from '@app/store/connection.store';
import { ApiCancelledError } from '@app/util/api-cancelled-error';
import { HttpError } from '@app/util/http-error';

const MODULE_SEGMENT: Record<ApiModule, string> = {
	auth: 'auth',
	friendship: 'friendship',
	game: 'game',
	gameInvitation: 'game-invitation',
	liveGame: 'live-game',
	notification: 'notification',
	position: 'position',
	puzzle: 'puzzle',
	puzzleBookmark: 'puzzle-bookmark',
	puzzleShare: 'puzzle-share',
	sync: 'sync',
	training: 'training',
	user: 'user',
	userBlock: 'user-block',
	userSetting: 'user-setting',
};

const IS_WRITE: Record<ApiVerb, boolean> = {
	GET: false,
	POST: true,
	PUT: true,
	PATCH: true,
	DELETE: true,
};

const WRITE_HEADERS = new HttpHeaders({ [SYNC_SCHEMA_HEADER]: SYNC_SCHEMA_VERSION.toString() });

@Injectable({
	providedIn: 'root',
})
export class ApiSdkService {
	private readonly httpClient = inject(HttpClient);
	private readonly router = inject(Router);
	private readonly connectionStore = inject(ConnectionStore);

	private readonly navigations = this.router.events.pipe(
		filter((event): event is NavigationStart => event instanceof NavigationStart),
	);

	private readonly writesInFlight = signal(0);
	private readonly readsInFlight = signal(0);
	private readonly upgradeRequired = signal(false);

	readonly pendingWrites = this.writesInFlight.asReadonly();
	readonly isSaving = computed(() => 0 < this.writesInFlight());
	readonly isFetching = computed(() => 0 < this.readsInFlight());
	readonly isOutdated = this.upgradeRequired.asReadonly();

	readonly GET = {
		auth: this.caller<AuthGetRoutes>('GET', 'auth'),
		friendship: this.caller<FriendshipGetRoutes>('GET', 'friendship'),
		game: this.caller<GameGetRoutes>('GET', 'game'),
		gameInvitation: this.caller<GameInvitationGetRoutes>('GET', 'gameInvitation'),
		liveGame: this.caller<LiveGameGetRoutes>('GET', 'liveGame'),
		notification: this.caller<NotificationGetRoutes>('GET', 'notification'),
		position: this.caller<PositionGetRoutes>('GET', 'position'),
		puzzle: this.caller<PuzzleGetRoutes>('GET', 'puzzle'),
		puzzleBookmark: this.caller<PuzzleBookmarkGetRoutes>('GET', 'puzzleBookmark'),
		puzzleShare: this.caller<PuzzleShareGetRoutes>('GET', 'puzzleShare'),
		sync: this.caller<SyncGetRoutes>('GET', 'sync'),
		training: this.caller<TrainingGetRoutes>('GET', 'training'),
		user: this.caller<UserGetRoutes>('GET', 'user'),
		userBlock: this.caller<UserBlockGetRoutes>('GET', 'userBlock'),
		userSetting: this.caller<UserSettingGetRoutes>('GET', 'userSetting'),
	};

	readonly POST = {
		auth: this.caller<AuthPostRoutes>('POST', 'auth'),
		friendship: this.caller<FriendshipPostRoutes>('POST', 'friendship'),
		gameInvitation: this.caller<GameInvitationPostRoutes>('POST', 'gameInvitation'),
		notification: this.caller<NotificationPostRoutes>('POST', 'notification'),
		puzzle: this.caller<PuzzlePostRoutes>('POST', 'puzzle'),
		puzzleShare: this.caller<PuzzleSharePostRoutes>('POST', 'puzzleShare'),
		sync: this.caller<SyncPostRoutes>('POST', 'sync'),
		userBlock: this.caller<UserBlockPostRoutes>('POST', 'userBlock'),
	};

	readonly PUT = {
		puzzleBookmark: this.caller<PuzzleBookmarkPutRoutes>('PUT', 'puzzleBookmark'),
		userSetting: this.caller<UserSettingPutRoutes>('PUT', 'userSetting'),
	};

	readonly PATCH = {
		friendship: this.caller<FriendshipPatchRoutes>('PATCH', 'friendship'),
		game: this.caller<GamePatchRoutes>('PATCH', 'game'),
		gameInvitation: this.caller<GameInvitationPatchRoutes>('PATCH', 'gameInvitation'),
		user: this.caller<UserPatchRoutes>('PATCH', 'user'),
	};

	readonly DELETE = {
		friendship: this.caller<FriendshipDeleteRoutes>('DELETE', 'friendship'),
		gameInvitation: this.caller<GameInvitationDeleteRoutes>('DELETE', 'gameInvitation'),
		puzzleBookmark: this.caller<PuzzleBookmarkDeleteRoutes>('DELETE', 'puzzleBookmark'),
		userBlock: this.caller<UserBlockDeleteRoutes>('DELETE', 'userBlock'),
		userSetting: this.caller<UserSettingDeleteRoutes>('DELETE', 'userSetting'),
	};

	private caller<M extends ApiEndpointMap<M>>(verb: ApiVerb, module: ApiModule): ApiCaller<M> {
		return (route: string, options: ApiCallOptions = {}) => this.send(verb, module, route, options);
	}

	private send(
		verb: ApiVerb,
		module: ApiModule,
		route: string,
		options: ApiCallOptions,
	): Promise<unknown> {
		const isWrite = IS_WRITE[verb];
		const url = buildUrl(MODULE_SEGMENT[module], route, options.path);
		const request = this.httpClient
			.request<unknown>(verb, url, toHttpOptions(isWrite, options))
			.pipe(
				timeout({
					first: ApiPolicy.requestTimeoutMs,
					with: () => throwError(() => new HttpErrorResponse({ status: 0, url })),
				}),
			);
		const answer = this.awaitAnswer(request, options.cancellable ?? !isWrite, `${verb} ${url}`);

		return this.connectionStore.check(
			this.count(isWrite ? this.writesInFlight : this.readsInFlight, this.watchUpgrade(answer)),
		);
	}

	private async watchUpgrade(answer: Promise<unknown>): Promise<unknown> {
		try {
			return await answer;
		} catch (error) {
			if (HttpError.hasStatus(error, HttpStatusCode.UpgradeRequired)) {
				this.upgradeRequired.set(true);
			}

			throw error;
		}
	}

	private async awaitAnswer(
		request: Observable<unknown>,
		cancellable: boolean,
		description: string,
	): Promise<unknown> {
		if (!cancellable) {
			return firstValueFrom(request);
		}

		try {
			return await firstValueFrom(request.pipe(takeUntil(this.navigations)));
		} catch (error) {
			if (error instanceof EmptyError) {
				throw new ApiCancelledError(description);
			}

			throw error;
		}
	}

	private async count(counter: WritableSignal<number>, answer: Promise<unknown>): Promise<unknown> {
		counter.update((pending) => pending + 1);

		try {
			return await answer;
		} finally {
			counter.update((pending) => pending - 1);
		}
	}
}

function buildUrl(
	segment: string,
	route: string,
	path: Readonly<Record<string, string>> | undefined,
): string {
	const resolved = Object.entries(path ?? {}).reduce(
		(url, [name, value]) => url.replace(`:${name}`, encodeURIComponent(value)),
		route,
	);

	return `${API_BASE_URL}/${segment}${resolved}`;
}

function toHttpOptions(
	isWrite: boolean,
	options: ApiCallOptions,
): { params: HttpParams; body?: unknown; headers?: HttpHeaders } {
	if (isWrite) {
		return {
			params: toHttpParams(options.query),
			body: options.params ?? {},
			headers: WRITE_HEADERS,
		};
	}

	return { params: toHttpParams({ ...options.query, ...options.params }) };
}

function toHttpParams(source: Readonly<Record<string, unknown>> | undefined): HttpParams {
	return Object.entries(source ?? {}).reduce(
		(params, [key, value]) => appendParam(params, key, value),
		new HttpParams(),
	);
}

function appendParam(params: HttpParams, key: string, value: unknown): HttpParams {
	if ('string' === typeof value) {
		return params.append(key, value);
	}

	if ('number' === typeof value || 'boolean' === typeof value) {
		return params.append(key, value.toString());
	}

	if (isList(value)) {
		return value.reduce<HttpParams>((next, entry) => appendParam(next, key, entry), params);
	}

	return params;
}

const isList = (value: unknown): value is readonly unknown[] => Array.isArray(value);
