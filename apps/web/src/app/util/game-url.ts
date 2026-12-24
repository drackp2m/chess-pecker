export abstract class GameUrl {
	static of(uuid: string): string {
		return `/play/game/${uuid}`;
	}

	static isOpen(currentUrl: string, uuid: string): boolean {
		return GameUrl.of(uuid) === currentUrl.split(/[?#]/u, 1)[0];
	}
}
