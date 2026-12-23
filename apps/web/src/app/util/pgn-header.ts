import type { PgnHeaders, PgnOutline } from '@chesspecker/chess';

import {
	HeaderCandidate,
	HeaderFallbacks,
	HeaderGap,
	KEY_HEADERS,
	KeyHeader,
} from '@app/definition/game-import.type';

const DATE = /^\s*(\d{4})[./-](\d{1,2}|\?\?)[./-](\d{1,2}|\?\?)(?!\d)/;

const TIME = /^\s*(\d{2}):(\d{2}):(\d{2})/;

const UNKNOWN = '??';

export abstract class PgnHeader {
	static read(
		headers: PgnHeaders,
		header: KeyHeader,
		fallbacks: HeaderFallbacks = {},
	): string | undefined {
		const fallback = fallbacks[header];

		return (
			this.usable(header, headers[header]) ??
			(undefined === fallback ? undefined : this.usable(header, headers[fallback]))
		);
	}

	static dayOf(headers: PgnHeaders, fallbacks: HeaderFallbacks = {}): Date | undefined {
		const date = this.read(headers, 'Date', fallbacks);

		if (undefined === date) {
			return undefined;
		}

		const [year = 0, month = 1, day = 1] = date
			.split('.')
			.map((part) => (UNKNOWN === part ? 1 : Number(part)));

		return new Date(Date.UTC(year, month - 1, day));
	}

	static timeOf(headers: PgnHeaders, fallbacks: HeaderFallbacks = {}): number | undefined {
		const day = this.dayOf(headers, fallbacks);
		const [, hours, minutes, seconds] = TIME.exec(headers['UTCTime'] ?? '') ?? [];
		const elapsed = 3600 * Number(hours ?? 0) + 60 * Number(minutes ?? 0) + Number(seconds ?? 0);

		return undefined === day ? undefined : day.getTime() + 1000 * elapsed;
	}

	static gapsOf(games: readonly PgnOutline[]): HeaderGap[] {
		return KEY_HEADERS.flatMap((header) => {
			const lacking = games.filter((game) => undefined === this.read(game.headers, header));
			const candidates = this.candidatesFor(header, lacking);

			return 0 === candidates.length ? [] : [{ header, games: lacking.length, candidates }];
		});
	}

	private static candidatesFor(header: KeyHeader, games: readonly PgnOutline[]): HeaderCandidate[] {
		const counts = new Map<string, number>();
		const keys: readonly string[] = KEY_HEADERS;

		for (const [name, value] of games.flatMap((game) => Object.entries(game.headers))) {
			if (!keys.includes(name) && undefined !== this.usable(header, value)) {
				counts.set(name, (counts.get(name) ?? 0) + 1);
			}
		}

		return [...counts]
			.map(([name, count]) => ({ name, games: count }))
			.sort((left, right) => right.games - left.games);
	}

	private static usable(header: KeyHeader, value: string | undefined): string | undefined {
		if (undefined === value) {
			return undefined;
		}

		return 'Date' === header ? this.usableDate(value) : this.usableName(value);
	}

	private static usableName(value: string): string | undefined {
		const name = value.trim();

		return '' === name || /^[?-]+$/.test(name) ? undefined : name;
	}

	private static usableDate(value: string): string | undefined {
		const [, year, month, day] = DATE.exec(value) ?? [];

		if (undefined === year || undefined === month || undefined === day) {
			return undefined;
		}

		return this.isInCalendar(Number(year), month, day)
			? [year, month.padStart(2, '0'), day.padStart(2, '0')].join('.')
			: undefined;
	}

	private static isInCalendar(year: number, month: string, day: string): boolean {
		const monthNumber = UNKNOWN === month ? 1 : Number(month);
		const dayNumber = UNKNOWN === day ? 1 : Number(day);
		const date = new Date(Date.UTC(year, monthNumber - 1, dayNumber));

		return (
			1000 <= year && monthNumber === date.getUTCMonth() + 1 && dayNumber === date.getUTCDate()
		);
	}
}
