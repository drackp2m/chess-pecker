import { parseTimeControl } from '@chesspecker/api-definitions';

import type { TranslationRef } from '@app/definition/i18n.type';
import { I18n, i18nRef } from '@app/i18n';

const SECOND_MS = 1_000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

export abstract class TimeControlText {
	static time(value: string): TranslationRef | undefined {
		const control = parseTimeControl(value);

		if (undefined === control) {
			return undefined;
		}

		if ('move' === control.kind) {
			return 0 === control.perMoveMs % DAY_MS
				? i18nRef(I18n.match.CLOCK_DAYS, { days: control.perMoveMs / DAY_MS })
				: undefined;
		}

		return this.clock(control.initialMs);
	}

	static bonus(value: string): TranslationRef | undefined {
		const control = parseTimeControl(value);

		if (undefined === control || 'move' === control.kind) {
			return undefined;
		}

		if (0 < control.incrementMs) {
			return i18nRef(I18n.match.CLOCK_INCREMENT, { seconds: control.incrementMs / SECOND_MS });
		}

		return 0 < control.delayMs
			? i18nRef(I18n.match.CLOCK_DELAY, { seconds: control.delayMs / SECOND_MS })
			: undefined;
	}

	private static clock(initialMs: number): TranslationRef | undefined {
		if (0 === initialMs || 0 !== initialMs % MINUTE_MS) {
			return undefined;
		}

		return 0 === initialMs % HOUR_MS
			? i18nRef(I18n.match.CLOCK_HOURS, { hours: initialMs / HOUR_MS })
			: i18nRef(I18n.match.CLOCK_MINUTES, { minutes: initialMs / MINUTE_MS });
	}
}
