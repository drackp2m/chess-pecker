import { PgnHeaders } from './chess.type';

const SEEDS: readonly number[] = [0, 1];

const MARKS = /[!?]/g;

export abstract class ChessPgnKey {
	static of(headers: PgnHeaders, moves: readonly string[]): string {
		const names = Object.keys(headers).sort((left, right) => (left < right ? -1 : 1));
		const text = JSON.stringify([
			names.map((name) => [name, headers[name]]),
			moves.map((move) => move.replace(MARKS, '')),
		]);

		return SEEDS.map((seed) => this.hash(text, seed).toString(36)).join('-');
	}

	private static hash(text: string, seed: number): number {
		let high = 0xdeadbeef ^ seed;
		let low = 0x41c6ce57 ^ seed;

		for (let index = 0; index < text.length; index += 1) {
			const code = text.charCodeAt(index);

			high = Math.imul(high ^ code, 2_654_435_761);
			low = Math.imul(low ^ code, 1_597_334_677);
		}

		const mixedHigh = this.mix(high, low);
		const mixedLow = this.mix(low, mixedHigh);

		return 0x1_0000_0000 * (0x1f_ffff & mixedLow) + (mixedHigh >>> 0);
	}

	private static mix(value: number, other: number): number {
		return (
			Math.imul(value ^ (value >>> 16), 2_246_822_507) ^
			Math.imul(other ^ (other >>> 13), 3_266_489_909)
		);
	}
}
