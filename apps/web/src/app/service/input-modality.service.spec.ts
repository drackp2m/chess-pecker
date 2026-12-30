import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { InputModalityService } from '@app/service/input-modality.service';

describe('InputModalityService', () => {
	it('does not assume a keyboard before any interaction', () => {
		const service = TestBed.inject(InputModalityService);

		expect(service.isKeyboard()).toBe(false);
	});

	it('ignores keyboard shortcuts', () => {
		const service = TestBed.inject(InputModalityService);

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', metaKey: true }));

		expect(service.isKeyboard()).toBe(false);
	});

	it('follows the last device used', () => {
		const service = TestBed.inject(InputModalityService);

		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));

		expect(service.isKeyboard()).toBe(true);

		document.dispatchEvent(new Event('pointerdown'));

		expect(service.isKeyboard()).toBe(false);
	});
});
