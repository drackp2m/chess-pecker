import { PgnMoveTime } from './chess.type';

const COMMAND = /\[%(clk|emt)\s+((?:\d+:){0,2}\d+(?:\.\d+)?)\s*\]/g;

const TENTH_MS = 100;

const TENTHS_PER_SECOND = 10;

export abstract class ChessPgnTime {
	static read(comment: string): PgnMoveTime | undefined {
		let time: PgnMoveTime | undefined;

		for (const [, command, text = ''] of comment.matchAll(COMMAND)) {
			const ms = this.parse(text);

			time = { ...time, ...('clk' === command ? { clockMs: ms } : { tookMs: ms }) };
		}

		return time;
	}

	static write({ clockMs, tookMs }: PgnMoveTime): string[] {
		const commands = [
			...(undefined === clockMs ? [] : [`[%clk ${this.format(clockMs)}]`]),
			...(undefined === tookMs ? [] : [`[%emt ${this.format(tookMs)}]`]),
		];

		return commands.map((command, index) =>
			[0 === index ? '{' : '', command, commands.length - 1 === index ? '}' : ''].join(''),
		);
	}

	private static parse(text: string): number {
		const seconds = text.split(':').reduce((total, part) => total * 60 + Number(part), 0);

		return Math.round(seconds * 1_000);
	}

	private static format(ms: number): string {
		const tenths = Math.round(Math.max(0, ms) / TENTH_MS);
		const seconds = Math.floor(tenths / TENTHS_PER_SECOND);
		const minutes = Math.floor(seconds / 60);
		const hours = Math.floor(minutes / 60).toString();
		const rest = (tenths % TENTHS_PER_SECOND).toString();

		return `${hours}:${twoDigits(minutes % 60)}:${twoDigits(seconds % 60)}.${rest}`;
	}
}

function twoDigits(value: number): string {
	return value.toString().padStart(2, '0');
}
