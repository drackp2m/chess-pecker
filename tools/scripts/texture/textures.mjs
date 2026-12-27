import { clamp, createNoise, mix, smoothstep } from './noise.mjs';

const WHITE = [255, 255, 255];

function createKnots(seed, places) {
	const wobble = createNoise(seed);

	return (x, y) => {
		let push = 0;
		let dark = 0;
		let eye = 0;

		for (const [left, top, height, length] of places) {
			const along = x - left + 0.12 * wobble(x * 2.2, y * 2.2, 2);
			const down = y - top + 0.05 * wobble(x * 3 + 20, y * 3, 2);
			const half = height * height * Math.exp(-(along * along) / (length * length));
			const fade = Math.exp(-((along / length / 1.5) ** 2));
			const field = down * down - half;
			const outside = Math.sign(down) * Math.sqrt(Math.max(0, field));
			const inside = 2.6 * Math.sqrt(Math.max(0, -field));
			const reach = Math.hypot(along / 1.7, down) / (height * 0.42);

			push += (0 < field ? outside : inside) - down;
			dark += (1 - smoothstep(0.6, 1.15, reach)) * (0.84 + 0.16 * Math.sin(reach * 11));
			eye += (1 - smoothstep(0.4, 2.2, Math.abs(down) / height)) * fade;
		}

		return { push, dark: clamp(dark), eye: clamp(eye) };
	};
}

function createMaple() {
	const knotAt = createKnots(67, [
		[1.9, 2.3, 0.19, 0.42],
		[7.4, 1.6, 0.16, 0.36],
		[4.6, 5.2, 0.22, 0.5],
		[8.3, 6.9, 0.18, 0.45],
		[2.2, 8.1, 0.15, 0.32],
	]);
	const drift = createNoise(11);
	const bend = createNoise(23);
	const fibre = createNoise(37);
	const tone = createNoise(61);

	return (x, y) => {
		const knot = knotAt(x, y);
		const swell = smoothstep(0.02, 0.4, tone(x * 0.16 + 21, y * 0.3, 2));
		const sway = (0.2 + 0.55 * swell) * drift(x * 0.28, y * 0.5, 2);
		const v = y + knot.push + sway + 0.03 * bend(x * 0.8, y * 2, 2);
		const rings = v * 8.5 + 2.2 * bend(x * 0.04 + 3, v * 0.6, 2);
		const phase = rings - Math.floor(rings);
		const ring = smoothstep(0.45, 0.88, phase) * (1 - smoothstep(0.88, 1, phase));
		const depth = clamp(0.35 + 0.5 * knot.eye + 1.5 * tone(x * 0.12, Math.floor(rings) * 3.7, 2));
		const plank = clamp(0.5 + 1.2 * tone(x * 0.14 + 7, v * 0.42, 2));
		const fibres = fibre(x * 0.8, v * 44, 3);
		const dark = 0.01 + 0.22 * ring * depth + 0.2 * plank + 0.14 * fibres;

		const plain = mix(WHITE, [112, 112, 112], clamp(dark));

		return mix(plain, [138, 98, 70], 0.8 * clamp(knot.dark));
	};
}

function createSapele() {
	const knotAt = createKnots(661, [
		[2.7, 3.4, 0.18, 0.44],
		[6.9, 2.2, 0.15, 0.36],
		[5.1, 7.3, 0.21, 0.48],
	]);
	const drift = createNoise(607);
	const ribbon = createNoise(613);
	const pore = createNoise(631);
	const fibre = createNoise(641);
	const tone = createNoise(653);

	return (x, y) => {
		const knot = knotAt(x, y);
		const sway = 0.22 * drift(x * 0.22, y * 0.4, 2) + 0.012 * drift(x * 2.4, y * 3, 2);
		const v = y + knot.push + sway;
		const lines = knot.eye * (0.5 + 0.5 * Math.sin(v * 62));
		const plank = clamp(0.5 + 0.22 * knot.eye + 1.3 * tone(x * 0.16, (y + sway) * 0.36, 2));
		const band = clamp(0.5 + 1.1 * (1 - 0.8 * knot.eye) * ribbon(x * 0.3, v * 2.4, 3));
		const pores = smoothstep(0.05, 0.42, pore(x * 5, v * 78, 2));
		const fibres = fibre(x * 1.4, v * 30, 3);
		const plain = 0.03 + 0.38 * plank + 0.2 * band + 0.24 * pores + 0.18 * fibres;
		const dark = plain + 0.2 * lines + 0.6 * knot.dark;

		return mix(WHITE, [84, 84, 84], clamp(dark));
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
		const dark = 0.42 * strong + 0.32 * thin + 0.26 * cloud * cloud + 0.04 * grain;

		return mix(WHITE, [178, 104, 112], clamp(dark));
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

function createLedges() {
	const warp = createNoise(307);
	const layer = createNoise(331);
	const grain = createNoise(347);
	const cloud = createNoise(367);

	return (along, across, height) => {
		const chips = grain(along * 9, across * 9, 2);
		const jagged = 0.16 * warp(along * 2.6 + 20, across * 2.6, 4) + 0.05 * chips;
		const phase = height + jagged - Math.floor(height + jagged);
		const presence = smoothstep(-0.12, 0.3, layer(along * 0.7 + 60, across * 1.2, 2));
		const width = 0.05 + 0.1 * clamp(0.5 + cloud(along * 1.6, across * 1.6, 2));
		const crack = smoothstep(1 - width, 0.99, phase);
		const shine = clamp(0.5 + 1.6 * grain(along * 2, across * 2 + 9, 2));
		const lip = (1 - smoothstep(0, 0.07, phase)) * shine;

		return presence * (0.34 * crack - 0.26 * lip);
	};
}

function createSlate() {
	const warp = createNoise(307);
	const layer = createNoise(331);
	const grain = createNoise(347);
	const cloud = createNoise(367);
	const ledgeAt = createLedges();

	const heightAt = (along, across) => {
		const bent = across + 0.5 * warp(along * 0.5, across * 0.5, 2);

		return 1.15 * bent + 1.5 * layer(along * 0.3, bent * 0.8, 3);
	};

	return (x, y) => {
		const along = 0.84 * x - 0.54 * y;
		const across = 0.54 * x + 0.84 * y;
		const height = heightAt(along, across);
		const slope = heightAt(along, across + 0.05) - height - 0.0575;
		const rough = smoothstep(-0.05, 0.35, cloud(along * 0.5 + 30, across * 1.1, 3));
		const flake = across + 0.12 * warp(along * 1.5, across * 1.5, 3);
		const wrinkle = grain(along * 2.2, flake * 13, 4);
		const mottle = cloud(x * 0.8, y * 0.8, 3);
		const dust = grain(x * 40, y * 40, 2);
		const relief = 1.1 * slope + ledgeAt(along, across, height) + (0.08 + 0.26 * rough) * wrinkle;

		return mix(WHITE, [74, 74, 75], clamp(0.42 + relief + 0.2 * mottle + 0.13 * dust));
	};
}

function createThreads(threads) {
	const dye = createNoise(419);
	const run = createNoise(431);
	const fibre = createNoise(443);
	const slub = createNoise(457);

	return (across, along, side, uneven) => {
		const index = Math.floor(across);
		const place = along / threads;
		const own = 2 * dye(index, side, 1);
		const knot = smoothstep(0.16, 0.42, slub(place * 1.7 + side, index * 5.3, 2));
		const width = 0.66 + 0.34 * slub(place * 3 + side, index * 9.1, 2) + 0.42 * knot;
		const offset = Math.abs(across - index - 0.5) * 2;
		const strands = fibre(across * 4 + side, along * 0.55, 2);
		const stretch = run(place * 2.2 + side, index * 7.3, 3);

		return {
			index,
			body: 1 - smoothstep(width - 0.35, width + 0.45, offset),
			tone: clamp(0.5 + uneven * (0.3 * own + 0.4 * stretch) + 0.3 * knot + 0.3 * strands),
		};
	};
}

function createLinen() {
	const threads = 24;
	const wander = createNoise(401);
	const fibre = createNoise(443);
	const threadAt = createThreads(threads);

	return (x, y) => {
		const u = x * threads + 0.7 * wander(x * 1.1, y * 1.1, 3) + 0.32 * wander(x * 7, y * 2, 2);
		const v = y * threads + 0.7 * wander(x * 1.1 + 40, y * 1.1, 3) + 0.32 * wander(x * 2, y * 7, 2);
		const warp = threadAt(u, v, 3, 0.6);
		const weft = threadAt(v, u, 90, 1);
		const isWarpOver = 0 === (warp.index + weft.index) % 2;
		const over = isWarpOver ? warp : weft;
		const under = isWarpOver ? weft : warp;
		const crown = Math.sin(Math.PI * (isWarpOver ? v - weft.index : u - warp.index));
		const top = over.body * (0.62 + 0.38 * crown);
		const light = top * (0.6 + 0.4 * over.tone) + (1 - top) * (0.36 + 0.3 * under.tone);

		return mix(WHITE, [132, 128, 120], clamp(0.92 - light + 0.12 * fibre(x * 50, y * 50, 2)));
	};
}

function createParchment() {
	const stain = createNoise(503);
	const crease = createNoise(521);
	const fibre = createNoise(541);
	const bend = createNoise(557);

	const foldAt = (x, y, scale) => Math.abs(crease(x * scale + scale * 9, y * scale, 1)) / scale;

	const heightAt = (x, y) => {
		const u = x + 0.16 * bend(x * 1.6, y * 1.6, 2);
		const v = y + 0.16 * bend(x * 1.6 + 30, y * 1.6, 2);

		return foldAt(u, v, 0.8) + 0.5 * foldAt(u, v, 2.3);
	};

	return (x, y) => {
		const slope = (heightAt(x + 0.012, y + 0.016) - heightAt(x, y)) / 0.02;
		const age = stain(x * 1.5 + 0.4 * bend(x * 2, y * 2, 3), y * 1.5, 6);
		const aged = smoothstep(-0.25, 0.4, age);
		const tide = smoothstep(0.02, 0.13, age) * (1 - smoothstep(0.13, 0.17, age));
		const veins = veinAt(crease(x * 1.8 + 0.5 * age, y * 1.8 + 40, 4), 0.02);
		const tooth = fibre(x * 58, y * 58, 2);
		const strands = fibre(x * 9 + 4 * bend(x, y, 2), y * 46, 2);
		const shade = 0.08 + 0.085 * slope + 0.11 * tooth + 0.09 * strands + 0.12 * veins;
		const tinted = mix(mix(WHITE, [240, 216, 168], 0.8 * aged), [206, 160, 100], 0.3 * tide);

		return mix(tinted, [118, 88, 56], clamp(shade));
	};
}

export const TEXTURES = {
	maple: { pixels: 1600, quality: 74, create: createMaple },
	sapele: { pixels: 1600, quality: 66, create: createSapele },
	marble: { pixels: 1700, quality: 72, create: createMarble },
	granite: { pixels: 1500, quality: 50, create: createGranite },
	slate: { pixels: 1800, quality: 60, create: createSlate },
	linen: { pixels: 1500, quality: 50, create: createLinen },
	parchment: { pixels: 2200, quality: 58, create: createParchment },
};
