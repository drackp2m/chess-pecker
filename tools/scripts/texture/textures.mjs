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

function createSlate() {
	const warp = createNoise(307);
	const layer = createNoise(331);
	const grain = createNoise(347);
	const cloud = createNoise(367);

	const heightAt = (x, y) => {
		const bend = 0.35 * warp(x * 0.8, y * 0.8, 3);
		const relief = layer(x * 0.55 + bend, y * 1.1 + bend, 5) * 2.6;
		const step = Math.floor(relief);

		return 0.45 * (step + smoothstep(0.35, 1, relief - step)) + 1.1 * relief;
	};

	return (x, y) => {
		const slope = heightAt(x + 0.02, y + 0.035) - heightAt(x, y);
		const edge = clamp(0.3 + slope * 0.95);
		const mottle = clamp(0.5 + 0.5 * cloud(x * 0.9, y * 1.3, 4));
		const dust = grain(x * 34, y * 40, 3);

		return mix(WHITE, [70, 76, 84], clamp(0.5 * edge + 0.24 * mottle + 0.2 * dust));
	};
}

function createThread(threads) {
	const dye = createNoise(419);
	const run = createNoise(431);

	return (across, along, side, uneven) => {
		const index = Math.floor(across);
		const own = 2 * dye(index, side, 1);
		const pale = smoothstep(0.74, 0.86, own);
		const offset = Math.abs(across - index - 0.5) * 2;
		const stretch = run((along / threads) * 2.6 + side, index * 7.3, 3);

		return {
			index,
			body: 1 - smoothstep(0.5 + 0.35 * pale, 1.12, offset),
			tone: clamp(0.46 + uneven * (0.3 * own + 1.05 * stretch) + 0.6 * pale),
		};
	};
}

function createLinen() {
	const threads = 27;
	const wave = createNoise(401);
	const fibre = createNoise(443);
	const threadAt = createThread(threads);

	return (x, y) => {
		const u = x * threads + 0.16 * wave(x * 2, y * 2, 2);
		const v = y * threads + 0.16 * wave(x * 2 + 40, y * 2, 2);
		const warp = threadAt(u, v, 3, 0.4);
		const weft = threadAt(v, u, 90, 1);
		const isWarpOver = 0 === (warp.index + weft.index) % 2;
		const over = isWarpOver ? warp : weft;
		const under = isWarpOver ? weft : warp;
		const crown = Math.sin(Math.PI * (isWarpOver ? v - weft.index : u - warp.index));
		const top = over.body * (0.45 + 0.55 * crown);
		const light = top * (0.62 + 0.38 * over.tone) + (1 - top) * (0.08 + 0.4 * under.tone);
		const hairs = fibre(x * 60, y * 60, 2);

		return mix(WHITE, [146, 142, 133], clamp(0.86 - light + 0.08 * hairs));
	};
}

function createParchment() {
	const stain = createNoise(503);
	const crease = createNoise(521);
	const fibre = createNoise(541);
	const fleck = createNoise(557);

	return (x, y) => {
		const u = x + 0.4 * crease(x * 0.8, y * 0.8, 3);
		const v = y + 0.4 * crease(x * 0.8 + 30, y * 0.8, 3);
		const blotch = smoothstep(-0.32, 0.5, stain(u * 0.75, v * 0.75, 5));
		const fold = veinAt(crease(u * 1.1 + 7, v * 1.1, 2), 0.035);
		const hair = veinAt(fibre(u * 7, v * 2.5, 2), 0.035) * clamp(0.35 + 2 * stain(x * 2, y * 2, 2));
		const speck = smoothstep(0.4, 0.56, fleck(x * 26, y * 26, 2));
		const tooth = fibre(x * 32, y * 32, 3);
		const dark = 0.05 + 0.23 * blotch + 0.11 * fold + 0.16 * hair + 0.22 * speck + 0.16 * tooth;

		return mix(WHITE, [100, 97, 92], clamp(dark));
	};
}

export const TEXTURES = {
	wood: { pixels: 1600, quality: 74, create: createWood },
	marble: { pixels: 1700, quality: 72, create: createMarble },
	granite: { pixels: 1500, quality: 50, create: createGranite },
	slate: { pixels: 1500, quality: 60, create: createSlate },
	linen: { pixels: 1500, quality: 50, create: createLinen },
	parchment: { pixels: 1500, quality: 66, create: createParchment },
};
