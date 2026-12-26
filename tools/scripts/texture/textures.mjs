import { clamp, createNoise, mix, smoothstep } from './noise.mjs';

const WHITE = [255, 255, 255];

function createWood() {
	const drift = createNoise(11);
	const bend = createNoise(23);
	const fibre = createNoise(37);
	const pore = createNoise(5);
	const tone = createNoise(61);

	return (x, y) => {
		const v = y + 0.5 * drift(x * 0.12, y * 0.35, 2) + 0.05 * bend(x * 0.7, y * 0.9, 2);
		const rings = v * 3.1 + 1.5 * bend(x * 0.05 + 3, v * 0.5, 2);
		const phase = rings - Math.floor(rings);
		const ring = smoothstep(0.15, 0.82, phase) * (1 - smoothstep(0.86, 1, phase));
		const depth = 0.35 + 0.9 * clamp(0.5 + tone(x * 0.08, Math.floor(rings) * 3.7, 2));
		const shade = clamp(0.5 + 1.3 * tone(x * 0.1 + 7, v * 0.55, 3));
		const pores = smoothstep(0.2, 0.42, pore(x * 2.1, v * 74, 2)) * (0.35 + 0.65 * ring);
		const fibres = fibre(x * 0.9, v * 46, 3);
		const dark = 0.06 + 0.27 * ring * depth + 0.3 * shade + 0.17 * fibres + 0.2 * pores;

		return mix(WHITE, [92, 92, 92], clamp(dark));
	};
}

function veinAt(value, width) {
	return Math.pow(clamp(1 - Math.abs(value) / width), 2);
}

function createMarble() {
	const warpX = createNoise(71);
	const warpY = createNoise(83);
	const wide = createNoise(97);
	const narrow = createNoise(101);

	return (x, y) => {
		const u = x + 1.1 * warpX(x * 0.6, y * 0.6, 5);
		const v = y + 1.1 * warpY(x * 0.6, y * 0.6, 5);
		const presence = clamp(0.55 + 1.6 * narrow(x * 0.7, y * 0.7, 2));
		const strong = veinAt(wide(u * 0.75, v * 0.75, 3), 0.05) * presence;
		const thin = veinAt(narrow(u * 1.7 + 9, v * 1.7, 3), 0.028) * 0.5;
		const cloud = clamp(0.42 + warpX(u * 0.9 + 4, v * 0.9, 5));
		const grain = warpY(x * 26, y * 26, 2);
		const dark = 0.5 * strong + 0.4 * thin + 0.3 * cloud * cloud + 0.05 * grain;

		return mix(WHITE, [96, 98, 108], clamp(dark));
	};
}

function createGranite() {
	const warpX = createNoise(131);
	const warpY = createNoise(151);
	const region = createNoise(173);
	const fleck = createNoise(191);
	const quartz = createNoise(211);
	const crystal = createNoise(229);

	return (x, y) => {
		const u = x + 0.018 * warpX(x * 24, y * 24, 3);
		const v = y + 0.018 * warpY(x * 24, y * 24, 3);
		const area = region(x * 3.2 + 9, y * 3.2, 2);
		const grey = warpY(u * 10, v * 10, 5) + 0.22 * area;
		const smoky = quartz(u * 15, v * 15, 4) + 0.35 * grey;
		const flecks = fleck(u * 25, v * 25, 3) + 0.3 * crystal(u * 48, v * 48, 2);
		const mica = flecks + 0.32 * grey + 0.12 * area;
		const grain = 1 + 0.08 * quartz(x * 44, y * 44, 2);
		const beige = smoothstep(-0.12, 0.26, warpX(u * 4.5, v * 4.5, 4));
		const light = smoothstep(0.02, 0.42, crystal(u * 11, v * 11, 4));

		let color = mix([248, 247, 246], [228, 221, 215], 0.7 * beige);

		color = mix(color, [190, 190, 192], 0.72 * smoothstep(-0.14, 0.4, grey));
		color = mix(color, [140, 142, 147], 0.55 * smoothstep(0.1, 0.56, smoky));
		color = mix(color, WHITE, 0.45 * light).map((channel) => channel * grain);
		color = mix(color, [104, 108, 116], 0.55 * smoothstep(0.26, 0.56, mica));

		return mix(color, [34, 36, 42], 0.88 * smoothstep(0.46, 0.62, mica));
	};
}

export const TEXTURES = {
	wood: { pixels: 1600, quality: 74, create: createWood },
	marble: { pixels: 1700, quality: 72, create: createMarble },
	granite: { pixels: 1500, quality: 50, create: createGranite },
};
