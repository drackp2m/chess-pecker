import { Injectable, signal } from '@angular/core';

import { paintRects } from '@app/util/board-mark';
import { BoardScene, BoardStage } from '@app/util/board-stage';

@Injectable({
	providedIn: 'root',
})
export class BoardPainterService {
	private readonly available = signal(true);

	readonly isAvailable = this.available.asReadonly();

	private stage: BoardStage | undefined;

	paint(canvas: HTMLCanvasElement, scene: BoardScene, squares?: readonly number[]): void {
		if (this.tryPaint(canvas, scene, squares)) {
			return;
		}

		const recovered = this.tryPaint(canvas, scene, squares);

		if (!recovered) {
			this.available.set(false);
		}
	}

	private tryPaint(
		canvas: HTMLCanvasElement,
		scene: BoardScene,
		squares?: readonly number[],
	): boolean {
		this.stage ??= BoardStage.create();

		const rects = paintRects(scene, squares);
		const picture = this.stage?.paint(scene, rects);
		const context = canvas.getContext('2d');

		if (undefined === picture || null === context) {
			this.stage = undefined;

			return false;
		}

		if (undefined === squares) {
			canvas.width = scene.width;
			canvas.height = scene.height;
		}

		for (const { x, y, width, height } of rects) {
			context.clearRect(x, y, width, height);
			context.drawImage(picture, x, y, width, height, x, y, width, height);
		}

		return true;
	}
}
