import { Component, input } from '@angular/core';

import { SvgComponent } from '@app/component/svg/svg.component';
import { RouterLinkDirective } from '@app/directive/router-link.directive';

@Component({
	selector: 'app-nav-row',
	templateUrl: './nav-row.component.html',
	styleUrl: './nav-row.component.scss',
	imports: [RouterLinkDirective, SvgComponent],
})
export class NavRowComponent {
	readonly link = input.required<string>();
	readonly label = input.required<string>();
	readonly detail = input('');
	readonly icon = input('');
}
