const CONFIRM_MS = 30_000;

const LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export function invitationExpiryLimit(): Date {
	return new Date(Date.now() - LIFETIME_MS);
}

export function isInvitationExpired(createdAt: Date): boolean {
	return createdAt.getTime() <= invitationExpiryLimit().getTime();
}

export function confirmWithinMs(readyAt: Date | null | undefined): number | null {
	if (null === readyAt || undefined === readyAt) {
		return null;
	}

	const remaining = readyAt.getTime() + CONFIRM_MS - Date.now();

	return 0 < remaining ? remaining : null;
}
