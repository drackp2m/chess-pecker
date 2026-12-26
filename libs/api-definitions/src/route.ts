import type { AuthUser, LoginRequest, RegisterRequest } from './auth';
import type { Avatar, UpdateAvatarRequest } from './avatar';
import type {
	BlockUserRequest,
	FriendRequests,
	FriendUser,
	Friendship,
	SendFriendRequest,
	UserBlock,
} from './friendship';
import type { GameDetail, PushGamesRequest, SyncGame } from './game';
import type {
	CreateGameInvitationRequest,
	GameInvitation,
	GameInvitations,
	RematchRequest,
} from './game-invitation';
import type { Lineage, ViaRequest } from './lineage';
import type { LiveGame, SyncFriendGame } from './live-game';
import type {
	ListNotificationsRequest,
	ReadNotificationsRequest,
	UserNotification,
} from './notification';
import type { CountedPage, ListOfUserRequest, ListPage, NewestPageRequest } from './page';
import type { PositionDetail, PushPositionsRequest, SyncPosition } from './position';
import type {
	ApiPuzzle,
	GetPuzzleCatalogRequest,
	ImportPuzzleRequest,
	ImportPuzzleResult,
	PuzzleCatalogPage,
	SearchPuzzleRequest,
} from './puzzle';
import type {
	PuzzleBookmark,
	PuzzleBookmarkHistoryEntry,
	UpsertPuzzleBookmarkRequest,
} from './puzzle-bookmark';
import type {
	CreatePuzzleShareRequest,
	GetSentPuzzleSharesRequest,
	PuzzleShare,
	PuzzleShareResultRequest,
} from './puzzle-share';
import type {
	GetSyncTrainingTreeRequest,
	PushBatchResult,
	PushTrainingRequest,
	PushTrainingResult,
	SyncPageRequest,
	SyncSummary,
	SyncTrainingTree,
} from './sync';
import type { GetTrainingAttemptsRequest, Training, TrainingAttemptHistory } from './training';
import type { GetUserAvatarsRequest, PublicUser, SearchUserRequest, UserAvatar } from './user';
import type { UpsertUserSettingRequest, UserSetting } from './user-setting';
import type {
	GameVisibility,
	ProfileVisibility,
	UpdateGameVisibilityRequest,
	UpdateProfileVisibilityRequest,
} from './visibility';

export interface ApiEndpoint {
	readonly path?: Readonly<Record<string, string>>;
	readonly params?: object;
	readonly query?: object;
	readonly response: unknown;
}

/**
 * Route-map constraint, bound to the map itself rather than `Record<string, ApiEndpoint>`:
 * interfaces get no implicit index signature and would never satisfy it.
 */
export type ApiEndpointMap<M> = Record<keyof M, ApiEndpoint>;

export type ApiVerb = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type ApiModule =
	| 'auth'
	| 'friendship'
	| 'game'
	| 'gameInvitation'
	| 'liveGame'
	| 'notification'
	| 'position'
	| 'puzzle'
	| 'puzzleBookmark'
	| 'puzzleShare'
	| 'sync'
	| 'training'
	| 'user'
	| 'userBlock'
	| 'userSetting';

export interface AuthGetRoutes {
	'/logout': { response: undefined };
	'/refresh-session': { response: undefined };
	'/me': { response: AuthUser };
}

export interface AuthPostRoutes {
	'/register': { params: RegisterRequest; response: AuthUser };
	'/login': { params: LoginRequest; response: undefined };
}

export interface FriendshipGetRoutes {
	'': { response: readonly FriendUser[] };
	'/request': { response: FriendRequests };
}

export interface FriendshipPostRoutes {
	'/request': { params: SendFriendRequest; response: Friendship };
}

export interface FriendshipPatchRoutes {
	'/:uuid/accept': { path: { uuid: string }; response: Friendship };
	'/:uuid/decline': { path: { uuid: string }; response: Friendship };
}

export interface FriendshipDeleteRoutes {
	'/:uuid': { path: { uuid: string }; response: undefined };
	'/user/:uuid': { path: { uuid: string }; response: undefined };
}

export interface GameGetRoutes {
	'': { query: ListOfUserRequest; response: ListPage<GameDetail> };
	'/exception': { query: NewestPageRequest; response: CountedPage<GameDetail> };
	'/:uuid': { path: { uuid: string }; query: ViaRequest; response: GameDetail };
	'/:uuid/lineage': { path: { uuid: string }; query: ViaRequest; response: Lineage };
}

export interface GamePatchRoutes {
	'/:uuid/visibility': {
		path: { uuid: string };
		params: UpdateGameVisibilityRequest;
		response: GameVisibility;
	};
}

export interface GameInvitationGetRoutes {
	'': { response: GameInvitations };
	'/:uuid': { path: { uuid: string }; response: GameInvitation };
}

export interface GameInvitationPostRoutes {
	'': { params: CreateGameInvitationRequest; response: GameInvitation };
	'/rematch': { params: RematchRequest; response: GameInvitation };
}

export interface GameInvitationPatchRoutes {
	'/:uuid/accept': { path: { uuid: string }; response: GameInvitation };
	'/:uuid/confirm': { path: { uuid: string }; response: GameInvitation };
	'/:uuid/postpone': { path: { uuid: string }; response: undefined };
	'/:uuid/decline': { path: { uuid: string }; response: undefined };
}

export interface GameInvitationDeleteRoutes {
	'/:uuid': { path: { uuid: string }; response: undefined };
}

export interface LiveGameGetRoutes {
	'': { response: readonly LiveGame[] };
}

export interface NotificationGetRoutes {
	/** Newest first, read ones included: the screen decides what a read row looks like. */
	'': { query: ListNotificationsRequest; response: readonly UserNotification[] };
}

export interface NotificationPostRoutes {
	'/read': { params: ReadNotificationsRequest; response: undefined };
}

export interface PositionGetRoutes {
	'': { query: ListOfUserRequest; response: ListPage<PositionDetail> };
	'/:uuid': { path: { uuid: string }; query: ViaRequest; response: PositionDetail };
	'/:uuid/lineage': { path: { uuid: string }; query: ViaRequest; response: Lineage };
}

export interface PuzzleGetRoutes {
	'': { query: SearchPuzzleRequest; response: readonly ApiPuzzle[] };
	'/catalog': { query: GetPuzzleCatalogRequest; response: PuzzleCatalogPage };
	'/:lichessId': { path: { lichessId: string }; response: ApiPuzzle };
}

export interface PuzzlePostRoutes {
	'/import': { params: ImportPuzzleRequest; response: ImportPuzzleResult };
}

export interface PuzzleBookmarkGetRoutes {
	'': { response: readonly PuzzleBookmark[] };
	'/history': { response: readonly PuzzleBookmarkHistoryEntry[] };
}

export interface PuzzleBookmarkPutRoutes {
	'/:lichessId': {
		path: { lichessId: string };
		params: UpsertPuzzleBookmarkRequest;
		response: PuzzleBookmark;
	};
}

export interface PuzzleBookmarkDeleteRoutes {
	'/:lichessId': {
		path: { lichessId: string };
		query: { eventUuid?: string; attemptUuid?: string; updatedAt?: string };
		response: undefined;
	};
}

export interface PuzzleShareGetRoutes {
	'/received': { response: readonly PuzzleShare[] };
	/** The replication feed: a page moved since `since`, oldest first. */
	'/sent': { query: GetSentPuzzleSharesRequest; response: readonly PuzzleShare[] };
	'/:uuid': { path: { uuid: string }; response: PuzzleShare };
}

export interface PuzzleSharePostRoutes {
	'': { params: CreatePuzzleShareRequest; response: PuzzleShare };
	/** Answering a challenge. It counts once, so a second call is refused rather than kept. */
	'/:uuid/attempt': {
		path: { uuid: string };
		params: PuzzleShareResultRequest;
		response: PuzzleShare;
	};
}

export interface SyncGetRoutes {
	/** What is on the other side, per table. One call decides what has to be pulled. */
	'': { response: SyncSummary };
	'/training/:uuid': {
		path: { uuid: string };
		query: GetSyncTrainingTreeRequest;
		response: SyncTrainingTree;
	};
	'/game': { query: SyncPageRequest; response: readonly SyncGame[] };
	'/game/:uuid': { path: { uuid: string }; response: SyncGame };
	'/friend-game': { query: SyncPageRequest; response: readonly SyncFriendGame[] };
	'/position': { query: SyncPageRequest; response: readonly SyncPosition[] };
}

export interface SyncPostRoutes {
	/** A training's whole tree. Idempotent through `clientRef`. */
	'/training': { params: PushTrainingRequest; response: PushTrainingResult };
	'/game': { params: PushGamesRequest; response: PushBatchResult };
	'/position': { params: PushPositionsRequest; response: PushBatchResult };
}

export interface TrainingGetRoutes {
	'': { response: readonly Training[] };
	'/:uuid/attempt': {
		path: { uuid: string };
		query: GetTrainingAttemptsRequest;
		response: TrainingAttemptHistory;
	};
}

export interface UserGetRoutes {
	'': { query: SearchUserRequest; response: readonly PublicUser[] };
	'/avatar': { query: GetUserAvatarsRequest; response: readonly UserAvatar[] };
	'/profile/:username': { path: { username: string }; response: PublicUser };
}

export interface UserPatchRoutes {
	'/avatar': { params: UpdateAvatarRequest; response: Avatar };
	'/visibility': { params: UpdateProfileVisibilityRequest; response: ProfileVisibility };
}

export interface UserBlockGetRoutes {
	'': { response: readonly UserBlock[] };
}

export interface UserBlockPostRoutes {
	'': { params: BlockUserRequest; response: UserBlock };
}

export interface UserBlockDeleteRoutes {
	'/:uuid': { path: { uuid: string }; response: undefined };
}

export interface UserSettingGetRoutes {
	'': { response: readonly UserSetting[] };
}

export interface UserSettingPutRoutes {
	'/:key': {
		path: { key: string };
		params: UpsertUserSettingRequest;
		response: UserSetting;
	};
}

export interface UserSettingDeleteRoutes {
	'/:key': { path: { key: string }; response: undefined };
}
