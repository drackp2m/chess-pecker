import type { FriendGame, GameDetail, PlayerRef, UserSummary } from '@chesspecker/api-definitions';
import { PieceColor } from '@chesspecker/chess';

import { FriendGameRow } from '@app/repository/definition/friend-game-schema.interface';

export abstract class FriendGameMapper {
	static toRow(game: FriendGame, userUuid: string): FriendGameRow | undefined {
		const playerColor = colorOf(game, userUuid);
		const { result } = game;

		if (undefined === playerColor || null === result) {
			return undefined;
		}

		return {
			uuid: game.uuid,
			kind: 'friend',
			white: game.white,
			black: game.black,
			playerColor,
			startFen: game.startFen,
			timeControl: game.timeControl,
			record: game.record,
			elapsedMs: game.elapsedMs,
			nowMs: game.nowMs,
			status: 'over',
			result,
			termination: game.termination,
			createdAt: new Date(game.createdAt),
			updatedAt: new Date(game.updatedAt),
		};
	}

	static toDetail(row: FriendGameRow): GameDetail {
		return {
			uuid: row.uuid,
			createdAt: row.createdAt.toISOString(),
			kind: row.kind,
			white: refOf(row.white),
			black: refOf(row.black),
			startFen: row.startFen,
			timeControl: row.timeControl,
			record: row.record,
			status: row.status,
			result: row.result,
			termination: row.termination,
		};
	}
}

function colorOf({ white, black }: FriendGame, userUuid: string): PieceColor | undefined {
	if (userUuid === white?.uuid) {
		return 'white';
	}

	return userUuid === black?.uuid ? 'black' : undefined;
}

function refOf(player: UserSummary | null): PlayerRef {
	return null === player
		? { kind: 'anonymous' }
		: { kind: 'user', user: { uuid: player.uuid, username: player.username, avatar: null } };
}
