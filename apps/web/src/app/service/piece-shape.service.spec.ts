import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { TURNED_PIECE_SHAPE } from '@app/definition/chess-piece-turned.constant';
import { PIECE_SHAPE } from '@app/definition/chess-piece.constant';
import { PieceShapeService } from '@app/service/piece-shape.service';

describe('PieceShapeService', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('draws the classic set until another one is loaded', async () => {
		const service = TestBed.inject(PieceShapeService);
		const loading = service.use('turned');

		expect(service.shape()).toBe(PIECE_SHAPE);

		await loading;

		expect(service.shape()).toBe(TURNED_PIECE_SHAPE);
	});

	it('keeps the last set asked for, whichever arrives last', async () => {
		const service = TestBed.inject(PieceShapeService);

		await Promise.all([service.use('turned'), service.use('classic')]);

		expect(service.shape()).toBe(PIECE_SHAPE);
	});
});
