import { Injectable, OnDestroy, signal } from '@angular/core';

import { SECTION_SCROLLER } from '@app/definition/section.constant';
import { ResizeEvent, ScrollEvent } from '@app/definition/service/viewport.interface';

const DEBOUNCE_TIMEOUT = 100;

@Injectable({ providedIn: 'root' })
export class ViewportService implements OnDestroy {
	readonly windowResized = signal<ResizeEvent>({
		type: 'resize',
		width: window.innerWidth,
		height: window.innerHeight,
		innerWidth: window.innerWidth,
		innerHeight: window.innerHeight,
		timestamp: Date.now(),
	});

	readonly routerOutletScroll = signal<ScrollEvent>({
		type: 'scroll',
		elementId: 'router-outlet',
		scrollTop: 0,
		scrollLeft: 0,
		scrollHeight: 0,
		scrollWidth: 0,
		timestamp: Date.now(),
	});

	private eventListeners = new Map<string, EventListener>();

	constructor() {
		this.setupScrollListener();
		this.setupResizeListener();
	}

	ngOnDestroy() {
		this.eventListeners.forEach((listener, key) => {
			const [elementId, eventType] = key.split('.') as [string, string];

			if ('resize' === eventType && 'window' === elementId) {
				window.removeEventListener('resize', listener);
			} else if ('scroll' === eventType) {
				document.removeEventListener('scroll', listener, { capture: true });
			}
		});

		this.eventListeners.clear();
	}

	private setupResizeListener() {
		let timeout: number | null = null;

		const resizeHandler = () => {
			if (null !== timeout) {
				window.clearTimeout(timeout);
			}

			timeout = window.setTimeout(() => {
				this.windowResized.set({
					type: 'resize',
					width: window.innerWidth,
					height: window.innerHeight,
					innerWidth: window.innerWidth,
					innerHeight: window.innerHeight,
					timestamp: Date.now(),
				});
				timeout = null;
			}, DEBOUNCE_TIMEOUT);
		};

		window.addEventListener('resize', resizeHandler);
		this.eventListeners.set('window.resize', resizeHandler);
	}

	private setupScrollListener() {
		let timeout: number | null = null;

		const scrollHandler = (event: Event) => {
			const { target } = event;

			if (!(target instanceof Element) || !target.matches(SECTION_SCROLLER)) {
				return;
			}

			if (null !== timeout) {
				window.clearTimeout(timeout);
			}

			timeout = window.setTimeout(() => {
				this.routerOutletScroll.set({
					type: 'scroll',
					elementId: 'router-outlet',
					scrollTop: target.scrollTop,
					scrollLeft: target.scrollLeft,
					scrollHeight: target.scrollHeight,
					scrollWidth: target.scrollWidth,
					timestamp: Date.now(),
				});
			}, DEBOUNCE_TIMEOUT);
		};

		document.addEventListener('scroll', scrollHandler, { capture: true });
		this.eventListeners.set('document.scroll', scrollHandler);
	}
}
