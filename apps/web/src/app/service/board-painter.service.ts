import { Injectable, signal } from '@angular/core';

import { BoardScene, BoardStage } from '@app/util/board-stage';

@Injectable({
	providedIn: 'root',
})
export class BoardPainterService {
	private readonly available = signal(true);

	readonly isAvailable = this.available.asReadonly();

	private stage: BoardStage | undefined;

	paint(canvas: HTMLCanvasElement, scene: BoardScene): void {
		if (this.tryPaint(canvas, scene)) {
			return;
		}

		const recovered = this.tryPaint(canvas, scene);

		if (!recovered) {
			this.available.set(false);
		}
	}

	private tryPaint(canvas: HTMLCanvasElement, scene: BoardScene): boolean {
		this.stage ??= BoardStage.create();

		const picture = this.stage?.paint(scene);
		const context = canvas.getContext('2d');

		if (undefined === picture || null === context) {
			this.stage = undefined;

			return false;
		}

		canvas.width = scene.width;
		canvas.height = scene.height;
		context.drawImage(picture, 0, 0);

		return true;
	}
}
