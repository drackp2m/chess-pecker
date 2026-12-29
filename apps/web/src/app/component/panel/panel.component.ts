import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';

import { SvgComponent } from '@app/component/svg/svg.component';
import { Check } from '@app/util/check';

@Component({
	selector: 'app-panel',
	templateUrl: './panel.component.html',
	styleUrl: './panel.component.scss',
	imports: [NgTemplateOutlet, SvgComponent],
})
export class PanelComponent {
	readonly heading = input('');
	readonly hint = input('');
	readonly collapsible = input(false, { transform: Check.isFalseAsStringOrTrue });
	readonly open = input(false);
}
