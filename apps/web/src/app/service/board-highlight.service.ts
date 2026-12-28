import { Injectable, afterRenderEffect, computed, inject, signal } from '@angular/core';

import { HIGHLIGHT_KINDS } from '@app/definition/board-highlight.constant';
import { BoardAppearanceService } from '@app/service/board-appearance.service';
import { ThemeService } from '@app/service/theme.service';
import {
	BoardSquares,
	HighlightReplacements,
	highlightColors,
	highlightReplacements,
	highlightVariables,
	visibleHighlights,
} from '@app/util/board-highlight';
import { Lab, labOfColor } from '@app/util/oklab';

const UNREAD_COLORS: readonly string[] = HIGHLIGHT_KINDS.flatMap(() => ['', '']);

@Injectable({
	providedIn: 'root',
})
export class BoardHighlightService {
	private readonly appearance = inject(BoardAppearanceService);
	private readonly theme = inject(ThemeService);

	private readonly squares = signal<BoardSquares | undefined>(undefined);
	private readonly hasLoaded = signal('complete' === document.readyState);

	private readonly chosen = computed(() => ({
		move: this.appearance.moveHighlight(),
		mistake: this.appearance.mistakeHighlight(),
	}));

	readonly shown = computed(() => {
		const squares = this.squares();

		return undefined === squares ? this.chosen() : visibleHighlights(this.chosen(), squares);
	});

	readonly replacements = computed<HighlightReplacements>(() => {
		const squares = this.squares();

		return undefined === squares ? {} : highlightReplacements(this.chosen(), squares);
	});

	readonly colors = computed(() => {
		const squares = this.squares();

		return undefined === squares ? UNREAD_COLORS : highlightColors(this.shown(), squares);
	});

	constructor() {
		window.addEventListener(
			'load',
			() => {
				this.hasLoaded.set(true);
			},
			{ once: true },
		);

		afterRenderEffect(() => {
			this.hasLoaded();
			this.theme.activeTheme();
			this.appearance.boardMaterial();
			this.appearance.boardColor();
			this.squares.set(readSquares());
		});

		afterRenderEffect(() => {
			const squares = this.squares();

			if (undefined !== squares) {
				applyVariables(highlightVariables(this.shown(), squares));
			}
		});
	}
}

function readSquares(): BoardSquares | undefined {
	const light = readColor('--board-square-light');
	const dark = readColor('--board-square-dark');

	return undefined === light || undefined === dark ? undefined : { light, dark };
}

function readColor(variable: string): Lab | undefined {
	const probe = document.createElement('span');

	probe.style.color = `var(${variable})`;
	document.body.append(probe);

	const { color } = getComputedStyle(probe);

	probe.remove();

	return labOfColor(color);
}

function applyVariables(variables: Readonly<Record<string, string>>): void {
	for (const [name, value] of Object.entries(variables)) {
		document.documentElement.style.setProperty(name, value);
	}
}
