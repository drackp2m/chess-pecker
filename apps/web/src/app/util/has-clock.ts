import { parseTimeControl } from '@chesspecker/api-definitions';

export function hasClock(timeControl: string): boolean {
	return 'clock' === parseTimeControl(timeControl)?.kind;
}
