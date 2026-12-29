import { pickOne } from './util.mjs';

const LEAST_DROP = 0.1;
const MOST_SLIP_DROP = 0.4;
const WIN_CHANCE_SLOPE = 0.00368208;

export function isMistake(weighed, move) {
	return LEAST_DROP <= dropOf(weighed, move);
}

export function slipFrom(weighed) {
	const slips = weighed.filter(({ move }) => {
		const drop = dropOf(weighed, move);

		return LEAST_DROP <= drop && MOST_SLIP_DROP >= drop;
	});

	return pickOne(slips)?.move;
}

function dropOf(weighed, move) {
	const played = weighed.find((candidate) => candidate.move === move);

	return undefined === played ? 0 : winChance(weighed[0].score) - winChance(played.score);
}

function winChance(score) {
	return 1 / (1 + Math.exp(-WIN_CHANCE_SLOPE * score));
}
