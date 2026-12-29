const TIME = new Intl.DateTimeFormat('es-ES', { timeStyle: 'medium' });

export function log(message) {
	console.log(`\x1b[2m${TIME.format(new Date())}\x1b[0m ${message}`);
}

export function stop(message) {
	console.error(message);
	process.exit(1);
}

export function reasonOf(error) {
	return error?.cause?.code ?? error?.message ?? String(error);
}

export function between(min, max) {
	return min + Math.random() * (max - min);
}

export function clamp(value, min, max) {
	return Math.min(Math.max(value, min), max);
}

export function pickOne(list) {
	return list[Math.floor(Math.random() * list.length)];
}

export function seconds(ms) {
	return `${(ms / 1_000).toFixed(1)} s`;
}
