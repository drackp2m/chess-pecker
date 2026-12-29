import { Component, input } from '@angular/core';

@Component({
	selector: 'app-field',
	templateUrl: './field.component.html',
	styleUrl: './field.component.scss',
})
export class FieldComponent {
	readonly heading = input.required<string>();
	readonly hint = input('');
}
