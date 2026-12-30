import { Component, input } from '@angular/core';

export interface SegmentShellViewModel {
	controlId: string;
	label: string;
	selected: boolean;
	disabled: boolean;
}

@Component({
	selector: 'app-segment-shell',
	templateUrl: './segment-shell.component.html',
	styleUrl: './segment-shell.component.scss',
	host: {
		'[class.is-selected]': 'viewModel().selected',
		'[class.is-disabled]': 'viewModel().disabled',
	},
})
export class SegmentShellComponent {
	readonly viewModel = input.required<SegmentShellViewModel>();
}
