import { Directive, OnChanges, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterLinkWithHref, UrlTree } from '@angular/router';

@Directive({
	selector: '[appRouterLink]',
	hostDirectives: [
		{ directive: RouterLink, inputs: ['queryParams'] },
		{
			directive: RouterLinkActive,
		},
	],
})
export class RouterLinkDirective implements OnChanges {
	appRouterLink = input<string | readonly string[] | UrlTree>();
	routerLinkActive = input('active');
	routerLinkActiveOptions = input({ exact: true });

	private routerLink = inject(RouterLink, { optional: true });
	private routerLinkWithHref = inject(RouterLinkWithHref, { optional: true });
	private routerLinkActiveDirective = inject(RouterLinkActive);

	ngOnChanges(): void {
		const link = this.appRouterLink();

		if (null !== this.routerLink) {
			this.routerLink.routerLink = link;
		}

		if (null !== this.routerLinkWithHref) {
			this.routerLinkWithHref.routerLink = link;
		}

		this.routerLinkActiveDirective.routerLinkActive = this.routerLinkActive();
		this.routerLinkActiveDirective.routerLinkActiveOptions = this.routerLinkActiveOptions();
	}
}
