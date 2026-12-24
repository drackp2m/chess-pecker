export const DEFAULT_AVOID_DISTRACTIONS = false;

export const MUTED_GAME_KEY = 'muted-game';

export function normalizeAvoidDistractions(value: unknown): boolean {
	return 'boolean' === typeof value ? value : DEFAULT_AVOID_DISTRACTIONS;
}
