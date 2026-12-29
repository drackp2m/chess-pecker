import { Directive, TemplateRef, inject } from '@angular/core';

@Directive({
	selector: 'ng-template[appStageExtra]',
})
export class StageExtraDirective {
	readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}
