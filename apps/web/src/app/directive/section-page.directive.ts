import {
	ComponentRef,
	Directive,
	OnInit,
	Type,
	ViewContainerRef,
	afterRenderEffect,
	effect,
	inject,
	input,
} from '@angular/core';

@Directive({
	selector: '[appSectionPage]',
})
export class SectionPageDirective implements OnInit {
	readonly appSectionPage = input.required<Type<unknown>>();
	readonly isPaused = input(false);

	private readonly container = inject(ViewContainerRef);

	private page: ComponentRef<unknown> | undefined;

	constructor() {
		effect(() => {
			if (!this.isPaused()) {
				this.page?.hostView.reattach();
			}
		});

		afterRenderEffect(() => {
			if (this.isPaused()) {
				this.page?.hostView.detach();
			}
		});
	}

	ngOnInit(): void {
		this.page = this.container.createComponent(this.appSectionPage());
	}
}
