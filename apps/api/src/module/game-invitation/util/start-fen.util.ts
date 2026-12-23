import { ChessFen, ChessRecord } from '@chesspecker/chess';

import { PreconditionFailedException } from '../../../shared/exception/precondition-failed.exception';

export function resolveStartFen(fen: string | undefined): string {
	if (undefined === fen) {
		return ChessFen.serialize(ChessFen.initial());
	}

	const replay = ChessRecord.replay(fen, []);

	if ('failure' === replay.kind) {
		throw new PreconditionFailedException('not a position', 'startFen');
	}

	if ('playing' !== ChessRecord.status(replay)) {
		throw new PreconditionFailedException('already over', 'startFen');
	}

	return ChessFen.serialize(ChessFen.parse(fen));
}
