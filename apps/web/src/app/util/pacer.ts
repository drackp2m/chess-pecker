import { Async } from '@app/util/async';

const STRETCH_MS = 40;

export class Pacer {
	private since = performance.now();

	async breathe(): Promise<boolean> {
		if (performance.now() - this.since < STRETCH_MS) {
			return false;
		}

		await Async.yieldThread();
		this.since = performance.now();

		return true;
	}
}
