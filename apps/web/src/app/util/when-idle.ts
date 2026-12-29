const IDLE_TIMEOUT_MS = 500;
const FALLBACK_DELAY_MS = 50;

export function whenIdle(): Promise<void> {
	return new Promise((resolve) => {
		if ('requestIdleCallback' in window) {
			window.requestIdleCallback(
				() => {
					resolve();
				},
				{ timeout: IDLE_TIMEOUT_MS },
			);
		} else {
			setTimeout(resolve, FALLBACK_DELAY_MS);
		}
	});
}
