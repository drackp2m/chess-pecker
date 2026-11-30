import type {
	PuzzleShareParticipant,
	PuzzleShare as PuzzleShareResponse,
	PuzzleShareResultRequest,
} from '@chesspecker/api-definitions';
import { EntityData } from '@mikro-orm/core';

import { Puzzle } from '../../puzzle/puzzle.entity';
import { PuzzleAttemptClosure } from '../../training/definition/puzzle-attempt-closure.enum';
import { User } from '../../user/user.entity';
import { PuzzleShareAttempt } from '../puzzle-share-attempt.entity';
import { PuzzleShareRecipient } from '../puzzle-share-recipient.entity';
import { PuzzleShare } from '../puzzle-share.entity';

export const SHARED = new Date('2026-08-18T09:00:00.000Z');

export const ANSWERED = new Date('2026-08-18T09:30:00.000Z');

export const ADA = new User({ uuid: 'ada', username: 'ada' });

export const BOB = new User({ uuid: 'bob', username: 'bob' });

export const CAROL = new User({ uuid: 'carol', username: 'carol' });

export const PUZZLE = new Puzzle({ uuid: 'puzzle-uuid', lichessId: 'AbCd1' });

export const RESULT: PuzzleShareResultRequest = {
	solved: true,
	closure: 'found',
	hintUsed: false,
	mistakeCount: 1,
	durationMs: 4000,
};

export function share(over: EntityData<PuzzleShare> = {}): PuzzleShare {
	return new PuzzleShare({
		uuid: 'share-uuid',
		sender: ADA,
		puzzle: PUZZLE,
		createdAt: SHARED,
		updatedAt: SHARED,
		...over,
	});
}

export function recipient(of: PuzzleShare, user: User): PuzzleShareRecipient {
	return new PuzzleShareRecipient({ uuid: `recipient-${user.uuid}`, share: of, recipient: user });
}

export function answer(of: PuzzleShare, user: User): PuzzleShareAttempt {
	return new PuzzleShareAttempt({
		uuid: `answer-${user.uuid}`,
		share: of,
		user,
		solved: true,
		closure: PuzzleAttemptClosure.Found,
		hintUsed: false,
		mistakeCount: 1,
		durationMs: 4000,
		createdAt: ANSWERED,
	});
}

export function waiting(user: User): PuzzleShareParticipant {
	return { user: { uuid: user.uuid, username: user.username }, result: null };
}

export function answered(user: User): PuzzleShareParticipant {
	return {
		user: { uuid: user.uuid, username: user.username },
		result: {
			uuid: `answer-${user.uuid}`,
			solved: true,
			closure: 'found',
			hintUsed: false,
			mistakeCount: 1,
			durationMs: 4000,
			createdAt: ANSWERED.toISOString(),
		},
	};
}

export function presented(over: Partial<PuzzleShareResponse> = {}): PuzzleShareResponse {
	return {
		uuid: 'share-uuid',
		lichessId: 'AbCd1',
		message: null,
		sender: waiting(ADA),
		recipients: [],
		createdAt: SHARED.toISOString(),
		updatedAt: SHARED.toISOString(),
		...over,
	};
}
