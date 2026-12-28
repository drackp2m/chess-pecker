import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { bindSetting } from '@app/util/setting-binding';

function bind() {
	const control = new FormControl('slow', { nonNullable: true, validators: [Validators.required] });
	const source = signal('slow');
	const rows = signal<readonly string[]>([]);
	const write = vi.fn((value: string) => {
		rows();
		source.set(value);
	});

	TestBed.runInInjectionContext(() => {
		bindSetting(control, source, write);
	});
	TestBed.tick();

	return { control, source, rows, write };
}

describe('bindSetting', () => {
	afterEach(() => {
		TestBed.resetTestingModule();
	});

	it('writes nothing until the control changes', () => {
		const { write } = bind();

		expect(write).not.toHaveBeenCalled();
	});

	it('mirrors the stored value on the control without writing it back', () => {
		const { control, source, write } = bind();

		source.set('fast');
		TestBed.tick();

		expect(control.value).toBe('fast');
		expect(write).not.toHaveBeenCalled();
	});

	it('writes a change of the control', () => {
		const { control, write } = bind();

		control.setValue('fast');
		TestBed.tick();

		expect(write).toHaveBeenCalledExactlyOnceWith('fast');
	});

	it('never writes a value the control refuses, like the empty one of a select', () => {
		const { control, source, write } = bind();

		control.setValue('');
		TestBed.tick();

		expect(write).not.toHaveBeenCalled();
		expect(source()).toBe('slow');
	});

	it('does not write again when saving changes what the write had read', () => {
		const { control, rows, write } = bind();

		control.setValue('fast');
		TestBed.tick();
		rows.set(['fast']);
		TestBed.tick();

		expect(write).toHaveBeenCalledTimes(1);
	});
});
