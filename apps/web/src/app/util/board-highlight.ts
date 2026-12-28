import {
	BoardHighlights,
	CLASHING_MISTAKE,
	HIGHLIGHT_KINDS,
	HIGHLIGHT_SHADE,
	HIGHLIGHT_TINT,
	HighlightId,
	Lch,
	MIN_HIGHLIGHT_DISTANCE,
	MIN_HIGHLIGHT_GAP,
	MISTAKE_HIGHLIGHTS,
	MOVE_HIGHLIGHTS,
} from '@app/definition/board-highlight.constant';
import { Lab, colorOfLch, fitChroma, labDistance, labOfLch } from '@app/util/oklab';

export interface BoardSquares {
	readonly light: Lab;
	readonly dark: Lab;
}

export type HighlightReplacements = Readonly<Partial<Record<HighlightId, HighlightId>>>;

type HighlightReplacement = readonly [HighlightId, HighlightId];

interface HighlightTone {
	readonly light: Lch;
	readonly dark: Lch;
}

const LIGHTNESS_STEP = 0.005;

const MIN_LIGHT_LIGHTNESS = 0.5;

export function visibleHighlights(chosen: BoardHighlights, squares: BoardSquares): BoardHighlights {
	const move = firstVisible([chosen.move, ...MOVE_HIGHLIGHTS], squares);
	const mistakes = [chosen.mistake, ...MISTAKE_HIGHLIGHTS].filter(
		(mistake) => mistake !== CLASHING_MISTAKE[move],
	);

	return { move, mistake: firstVisible(mistakes, squares) };
}

export function highlightReplacements(
	chosen: BoardHighlights,
	squares: BoardSquares,
): HighlightReplacements {
	const moves = MOVE_HIGHLIGHTS.map<HighlightReplacement>((move) => [
		move,
		visibleHighlights({ ...chosen, move }, squares).move,
	]);
	const mistakes = MISTAKE_HIGHLIGHTS.map<HighlightReplacement>((mistake) => [
		mistake,
		visibleHighlights({ ...chosen, mistake }, squares).mistake,
	]);

	return Object.fromEntries([...moves, ...mistakes].filter(([id, shown]) => id !== shown));
}

export function highlightVariables(
	highlights: BoardHighlights,
	squares: BoardSquares,
): Readonly<Record<string, string>> {
	return Object.fromEntries(
		HIGHLIGHT_KINDS.flatMap((kind) => {
			const { light, dark } = toneOn(highlights[kind], squares);

			return [
				[`--board-${kind}-light`, colorOfLch(light)],
				[`--board-${kind}-dark`, colorOfLch(dark)],
			];
		}),
	);
}

export function highlightColors(
	highlights: BoardHighlights,
	squares: BoardSquares,
): readonly string[] {
	return Object.values(highlightVariables(highlights, squares));
}

export function highlightDistance(id: HighlightId, squares: BoardSquares): number {
	const { light, dark } = toneOn(id, squares);

	return Math.min(
		labDistance(labOfLch(light), squares.dark),
		labDistance(labOfLch(dark), squares.dark),
	);
}

function firstVisible<T extends HighlightId>(ids: readonly T[], squares: BoardSquares): T {
	const visible = ids.find((id) => MIN_HIGHLIGHT_DISTANCE <= highlightDistance(id, squares));

	return visible ?? ids.reduce((best, id) => clearest(best, id, squares));
}

function clearest<T extends HighlightId>(best: T, id: T, squares: BoardSquares): T {
	return highlightDistance(id, squares) > highlightDistance(best, squares) ? id : best;
}

function toneOn(id: HighlightId, squares: BoardSquares): HighlightTone {
	const shade = HIGHLIGHT_SHADE[id].dark;
	const light = lightToneOn(id, squares.light.lightness);
	const lightness = Math.max(squares.dark.lightness + shade.shift, shade.minLightness);

	const dark = fitChroma({
		...HIGHLIGHT_TINT[id].dark,
		lightness: Math.min(lightness, light.lightness - MIN_HIGHLIGHT_GAP),
	});

	return { light, dark };
}

function lightToneOn(id: HighlightId, squareLightness: number): Lch {
	const { shift, minChroma } = HIGHLIGHT_SHADE[id].light;
	const tint = HIGHLIGHT_TINT[id].light;

	let lightness = squareLightness + shift;
	let tone = fitChroma({ ...tint, lightness });

	while (tone.chroma < minChroma && MIN_LIGHT_LIGHTNESS < lightness) {
		lightness -= LIGHTNESS_STEP;
		tone = fitChroma({ ...tint, lightness });
	}

	return tone;
}
