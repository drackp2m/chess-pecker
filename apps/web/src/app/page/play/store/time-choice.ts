import { OFFERED_TIME_CONTROLS } from '@chesspecker/api-definitions';

const BONUS = /[+~].*/;

export const TIME_BASES: readonly string[] = OFFERED_TIME_CONTROLS.filter(
	(timeControl) => timeControl === baseOf(timeControl),
);

export function baseOf(timeControl: string): string {
	return timeControl.replace(BONUS, '');
}

export function withBonusOf(base: string): readonly string[] {
	return OFFERED_TIME_CONTROLS.filter(
		(timeControl) => timeControl !== base && baseOf(timeControl) === base,
	);
}

export function changeBase(timeControl: string, base: string): string {
	const changed = `${base}${timeControl.slice(baseOf(timeControl).length)}`;

	return OFFERED_TIME_CONTROLS.includes(changed) ? changed : base;
}
