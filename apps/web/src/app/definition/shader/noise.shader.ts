export const NOISE_SHADER = `
uniform uint uSeed;

uint scramble(ivec2 cell, uint layer) {
	uvec3 state = uvec3(uvec2(cell), uSeed + layer * 0x9e3779b9u);

	state = state * 1664525u + 1013904223u;
	state.x += state.y * state.z;
	state.y += state.z * state.x;
	state.z += state.x * state.y;
	state ^= state >> 16u;

	return state.x + state.y * state.z;
}

float valueAt(ivec2 cell, uint layer) {
	return float(scramble(cell, layer) >> 8u) / 8388607.5 - 1.0;
}

float lattice(vec2 spot, uint layer) {
	vec2 corner = floor(spot);
	vec2 share = spot - corner;
	vec2 ease = share * share * share * (share * (share * 6.0 - 15.0) + 10.0);
	ivec2 cell = ivec2(corner);
	float a = valueAt(cell, layer);
	float b = valueAt(cell + ivec2(1, 0), layer);
	float c = valueAt(cell + ivec2(0, 1), layer);
	float d = valueAt(cell + ivec2(1, 1), layer);

	return mix(mix(a, b, ease.x), mix(c, d, ease.x), ease.y);
}

float noise(uint layer, vec2 spot, int octaves) {
	float sum = 0.0;
	float amplitude = 0.5;
	float frequency = 1.0;

	for (int octave = 0; octave < octaves; octave++) {
		sum += amplitude * lattice(spot * frequency + float(octave) * vec2(17.3, 9.1), layer);
		amplitude *= 0.5;
		frequency *= 2.0;
	}

	return sum;
}

float unit(float value) {
	return clamp(value, 0.0, 1.0);
}

vec3 rgb(float red, float green, float blue) {
	return vec3(red, green, blue) / 255.0;
}

float veinAt(float value, float width) {
	float vein = unit(1.0 - abs(value) / width);

	return vein * vein;
}
`;
