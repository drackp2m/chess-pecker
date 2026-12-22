import type { Visibility } from '@chesspecker/api-definitions';

export function effectiveVisibility(
	exception: Visibility | null | undefined,
	profile: Visibility,
): Visibility {
	return exception ?? profile;
}
