export const LINEN_SHADER = `
const float THREADS = 24.0;

struct Thread {
	float index;
	float body;
	float tone;
};

Thread threadAt(float across, float along, float side, float uneven) {
	float index = floor(across);
	float place = along / THREADS;
	float own = 2.0 * noise(419u, vec2(index, side), 1);
	float knot = smoothstep(0.16, 0.42, noise(457u, vec2(place * 1.7 + side, index * 5.3), 2));
	float slub = noise(457u, vec2(place * 3.0 + side, index * 9.1), 2);
	float width = 0.66 + 0.34 * slub + 0.42 * knot;
	float offset = abs(across - index - 0.5) * 2.0;
	float strands = noise(443u, vec2(across * 4.0 + side, along * 0.55), 2);
	float stretch = noise(431u, vec2(place * 2.2 + side, index * 7.3), 3);
	float body = 1.0 - smoothstep(width - 0.35, width + 0.45, offset);
	float tone = unit(0.5 + uneven * (0.3 * own + 0.4 * stretch) + 0.3 * knot + 0.3 * strands);

	return Thread(index, body, tone);
}

vec3 linenAt(vec2 spot) {
	vec2 slow = vec2(noise(401u, spot * 1.1, 3), noise(401u, spot * 1.1 + vec2(40.0, 0.0), 3));
	float quickAcross = noise(401u, spot * vec2(7.0, 2.0), 2);
	float quickAlong = noise(401u, spot * vec2(2.0, 7.0), 2);
	vec2 weave = spot * THREADS + 0.7 * slow + 0.32 * vec2(quickAcross, quickAlong);
	Thread warp = threadAt(weave.x, weave.y, 3.0, 0.6);
	Thread weft = threadAt(weave.y, weave.x, 90.0, 1.0);
	bool isWarpOver = 0.5 > mod(warp.index + weft.index, 2.0);
	float overBody = isWarpOver ? warp.body : weft.body;
	float overTone = isWarpOver ? warp.tone : weft.tone;
	float underTone = isWarpOver ? weft.tone : warp.tone;
	float crown = sin(3.14159265 * (isWarpOver ? weave.y - weft.index : weave.x - warp.index));
	float top = overBody * (0.62 + 0.38 * crown);
	float light = top * (0.6 + 0.4 * overTone) + (1.0 - top) * (0.36 + 0.3 * underTone);
	float dark = 0.92 - light + 0.12 * noise(443u, spot * 50.0, 2);

	return mix(vec3(1.0), rgb(132.0, 128.0, 120.0), unit(dark));
}
`;

export const PARCHMENT_SHADER = `
float foldAt(vec2 spot, float scale) {
	return abs(noise(521u, spot * scale + vec2(scale * 9.0, 0.0), 1)) / scale;
}

float parchmentHeightAt(vec2 spot) {
	float across = noise(557u, spot * 1.6, 2);
	float down = noise(557u, spot * 1.6 + vec2(30.0, 0.0), 2);
	vec2 bent = spot + 0.16 * vec2(across, down);

	return foldAt(bent, 0.8) + 0.5 * foldAt(bent, 2.3);
}

vec3 parchmentAt(vec2 spot) {
	float height = parchmentHeightAt(spot);
	float slope = (parchmentHeightAt(spot + vec2(0.012, 0.016)) - height) / 0.02;
	float drift = 0.4 * noise(557u, spot * 2.0, 3);
	float age = noise(503u, spot * 1.5 + vec2(drift, 0.0), 6);
	float aged = smoothstep(-0.25, 0.4, age);
	float tide = smoothstep(0.02, 0.13, age) * (1.0 - smoothstep(0.13, 0.17, age));
	float veins = veinAt(noise(521u, spot * 1.8 + vec2(0.5 * age, 40.0), 4), 0.02);
	float tooth = noise(541u, spot * 58.0, 2);
	float strand = spot.x * 9.0 + 4.0 * noise(557u, spot, 2);
	float strands = noise(541u, vec2(strand, spot.y * 46.0), 2);
	float shade = 0.08 + 0.085 * slope + 0.11 * tooth + 0.09 * strands + 0.12 * veins;
	vec3 stained = mix(vec3(1.0), rgb(229.0, 229.0, 229.0), 0.8 * aged);

	stained = mix(stained, rgb(167.0, 167.0, 167.0), 0.3 * tide);

	return mix(stained, rgb(93.0, 93.0, 93.0), unit(shade));
}
`;
