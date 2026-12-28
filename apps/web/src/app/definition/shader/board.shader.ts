import { BOARD_SIZE, SQUARE_COUNT } from '@chesspecker/chess';

export const BOARD_VERTEX_SHADER = `#version 300 es
void main() {
	vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));

	gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const BOARD_SHADER_HEAD = `#version 300 es
precision highp float;
precision highp int;

const int SIDE = ${BOARD_SIZE.toString()};

uniform vec4 uSquares[${SQUARE_COUNT.toString()}];
uniform vec2 uStrength;
uniform vec3 uLightTint;
uniform vec3 uDarkTint;
uniform vec2 uSize;
uniform float uFirstRow;
uniform int uSamples;

out vec4 outColor;
`;

export const BOARD_SHADER_MAIN = `
void main() {
	vec2 pixel = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
	vec2 scale = vec2(float(SIDE), float(SIDE) - uFirstRow) / uSize;
	vec2 centre = pixel * scale + vec2(0.0, uFirstRow);
	ivec2 square = clamp(ivec2(floor(centre)), ivec2(0), ivec2(SIDE - 1));
	vec4 place = uSquares[square.y * SIDE + square.x];
	bool isLight = 0 == ((square.x + square.y) & 1);
	vec3 sum = vec3(0.0);

	for (int down = 0; down < uSamples; down++) {
		for (int across = 0; across < uSamples; across++) {
			vec2 nudge = (vec2(float(across), float(down)) + 0.5) / float(uSamples) - 0.5;
			vec2 local = centre + nudge * scale - vec2(square) - 0.5;
			float x = place.x + local.x * place.z + local.y * place.w;
			float y = place.y + local.y * place.z - local.x * place.w;
			vec2 spot = vec2(x, y);

			sum += clamp(isLight ? lightAt(spot) : darkAt(spot), 0.0, 1.0);
		}
	}

	float strength = isLight ? uStrength.x : uStrength.y;
	vec3 tint = isLight ? uLightTint : uDarkTint;
	vec3 dark = 1.0 - sum / float(uSamples * uSamples);
	vec3 shade = min((1.0 - strength * dark) * pow(tint, dark), 1.0);
	float base = min(min(shade.r, shade.g), shade.b);

	outColor = vec4(shade - base, 1.0 - base);
}
`;
