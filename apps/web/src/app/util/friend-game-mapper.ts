import type { FriendGame, GameDetail, PlayerRef, UserSummary } from '@chesspecker/api-definitions';
import { PieceColor } from '@chesspecker/chess';

import {
	FriendGameContent,
	FriendGameRow,
} from '@app/repository/definition/friend-game-schema.interface';

export abstract class FriendGameMapper {
	static toRow(game: FriendGame, userUuid: string, savedAt: Date): FriendGameRow | undefined {
		const content = contentOf(game, userUuid);
		const { status, result, termination } = game;

		if (undefined === content) {
			return undefined;
		}

		if ('playing' === status) {
			return { ...content, status, result: null, termination: null, savedAt };
		}

		return null === result ? undefined : { ...content, status, result, termination };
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

function contentOf(game: FriendGame, userUuid: string): FriendGameContent | undefined {
	const playerColor = colorOf(game, userUuid);

	return undefined === playerColor
		? undefined
		: {
				uuid: game.uuid,
				kind: 'friend',
				white: game.white,
				black: game.black,
				playerColor,
				startFen: game.startFen,
				...(undefined === game.startPositionUuid
					? {}
					: { startPositionUuid: game.startPositionUuid }),
				timeControl: game.timeControl,
				record: game.record,
				elapsedMs: game.elapsedMs,
				explorations: game.explorations,
				nowMs: game.nowMs,
				createdAt: new Date(game.createdAt),
				updatedAt: new Date(game.updatedAt),
			};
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
