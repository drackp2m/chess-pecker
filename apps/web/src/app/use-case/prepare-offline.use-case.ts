import { Injectable } from '@angular/core';

import { STOCKFISH_FILES } from '@app/definition/stockfish.constant';
import { whenIdle } from '@app/util/when-idle';

@Injectable({
	providedIn: 'root',
})
export class PrepareOfflineUseCase {
	async execute(): Promise<void> {
		try {
			await this.keepStorage();
			await this.cacheEngine();
		} catch (error: unknown) {
			console.error('Could not get everything ready to open without network', error);
		}
	}

	private async keepStorage(): Promise<void> {
		const { storage } = navigator as Partial<Navigator>;
		const isInstalled = window.matchMedia('(display-mode: standalone)').matches;

		if (undefined === storage || !isInstalled || (await storage.persisted())) {
			return;
		}

		await storage.persist();
	}

	private async cacheEngine(): Promise<void> {
		const { serviceWorker } = navigator as Partial<Navigator>;

		if (undefined === serviceWorker) {
			return;
		}

		await this.whenControlled(serviceWorker);
		await whenIdle();

		for (const file of STOCKFISH_FILES) {
			if (undefined === (await caches.match(file))) {
				await fetch(file);
			}
		}
	}

	private async whenControlled(serviceWorker: ServiceWorkerContainer): Promise<void> {
		if (null !== serviceWorker.controller) {
			return;
		}

		await new Promise<void>((resolve) => {
			serviceWorker.addEventListener(
				'controllerchange',
				() => {
					resolve();
				},
				{ once: true },
			);
		});
	}
}
