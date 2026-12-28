import { MAX_BOARD_SEED } from '@app/definition/board-seed.constant';
import { Generate } from '@app/util/generate';
import { hashOf } from '@app/util/hash';

export function randomBoardSeed(): number {
	return Generate.randomNumber(0, MAX_BOARD_SEED);
}

export function boardSeedOf(...parts: readonly (string | number)[]): number {
	return hashOf(parts.join('|')) & MAX_BOARD_SEED;
}
