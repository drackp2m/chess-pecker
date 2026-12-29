import { Component, inject } from '@angular/core';

import { PageLoadStore } from '@app/store/page-load.store';

@Component({
	selector: 'app-load-bar',
	templateUrl: './load-bar.component.html',
	styleUrl: './load-bar.component.scss',
	host: {
		'aria-hidden': 'true',
	},
})
export class LoadBarComponent {
	protected readonly pageLoad = inject(PageLoadStore);
}
