import { Component, input } from '@angular/core';

export interface Stat {
	readonly label: string;
	readonly value: string;
	readonly detail?: string;
}

@Component({
	selector: 'app-stat-list',
	templateUrl: './stat-list.component.html',
	styleUrl: './stat-list.component.scss',
})
export class StatListComponent {
	readonly stats = input.required<readonly Stat[]>();
}
