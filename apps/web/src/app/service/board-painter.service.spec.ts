import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BoardMaterial } from '@app/definition/board-material.constant';
import { BoardPainterService } from '@app/service/board-painter.service';
import { BoardScene, BoardStage } from '@app/util/board-stage';

const SCENE: BoardScene = {
	material: {} as BoardMaterial,
	colors: ['rgb(0, 0, 0)', '', '', ''],
	marks: new Map(),
	windows: [],
	seed: 1,
	firstRow: 0,
	width: 80,
	height: 40,
	samples: 1,
};

const PICTURE = {} as HTMLCanvasElement;

const drawImage = vi.fn();

const clearRect = vi.fn();

function canvasOf(): HTMLCanvasElement {
	const getContext = () => ({ drawImage, clearRect });

	return { width: 0, height: 0, getContext } as unknown as HTMLCanvasElement;
}

function stageOf(picture: HTMLCanvasElement | undefined): BoardStage {
	return { paint: () => picture } as unknown as BoardStage;
}

describe('BoardPainterService', () => {
	let service: BoardPainterService;

	beforeEach(() => {
		drawImage.mockClear();
		clearRect.mockClear();
		service = TestBed.inject(BoardPainterService);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('gives up when the browser has no WebGL 2', () => {
		vi.spyOn(BoardStage, 'create').mockReturnValue(undefined);

		service.paint(canvasOf(), SCENE);

		expect(service.isAvailable()).toBe(false);
		expect(drawImage).not.toHaveBeenCalled();
	});

	it('starts over once when the context was lost', () => {
		const create = vi
			.spyOn(BoardStage, 'create')
			.mockReturnValueOnce(stageOf(undefined))
			.mockReturnValueOnce(stageOf(PICTURE));

		service.paint(canvasOf(), SCENE);

		expect(create).toHaveBeenCalledTimes(2);
		expect(service.isAvailable()).toBe(true);
		expect(drawImage).toHaveBeenCalledOnce();
	});

	it('paints every board with the same context, each at its own size', () => {
		const create = vi.spyOn(BoardStage, 'create').mockReturnValue(stageOf(PICTURE));
		const canvas = canvasOf();

		service.paint(canvasOf(), SCENE);
		service.paint(canvas, SCENE);

		expect(create).toHaveBeenCalledOnce();
		expect(canvas.width).toBe(SCENE.width);
		expect(canvas.height).toBe(SCENE.height);
	});

	it('copies only the squares it is asked for and keeps the rest of the picture', () => {
		vi.spyOn(BoardStage, 'create').mockReturnValue(stageOf(PICTURE));

		const canvas = canvasOf();

		service.paint(canvas, SCENE, [0, 9]);

		expect(canvas.width).toBe(0);
		expect(clearRect.mock.calls).toEqual([
			[0, 0, 10, 5],
			[10, 5, 10, 5],
		]);
		expect(drawImage).toHaveBeenLastCalledWith(PICTURE, 10, 5, 10, 5, 10, 5, 10, 5);
	});
});
