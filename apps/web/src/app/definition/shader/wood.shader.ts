import { KNOT_COUNT, MAPLE_KNOTS } from '@app/definition/board-knot.constant';

export const KNOT_SHADER = `
uniform vec4 uKnots[${KNOT_COUNT.toString()}];

struct Knot {
	float push;
	float dark;
	float eye;
};

Knot knotAt(vec2 spot, int first, int last, uint layer) {
	Knot knot = Knot(0.0, 0.0, 0.0);
	float wobbleAlong = 0.12 * noise(layer, spot * 2.2, 2);
	float wobbleDown = 0.05 * noise(layer, spot * 3.0 + vec2(20.0, 0.0), 2);

	for (int index = first; index < last; index++) {
		vec4 place = uKnots[index];
		float height = place.z;
		float along = spot.x - place.x + wobbleAlong;
		float down = spot.y - place.y + wobbleDown;
		float far = along / place.w;
		float bulge = height * height * exp(-far * far);
		float fade = exp(-far * far / 2.25);
		float field = down * down - bulge;
		float outside = sign(down) * sqrt(max(0.0, field));
		float inside = 2.6 * sqrt(max(0.0, -field));
		float reach = length(vec2(along / 1.7, down)) / (height * 0.42);

		knot.push += (0.0 < field ? outside : inside) - down;
		knot.dark += (1.0 - smoothstep(0.6, 1.15, reach)) * (0.84 + 0.16 * sin(reach * 11.0));
		knot.eye += (1.0 - smoothstep(0.4, 2.2, abs(down) / height)) * fade;
	}

	knot.dark = unit(knot.dark);
	knot.eye = unit(knot.eye);

	return knot;
}
`;

export const MAPLE_SHADER = `
vec3 mapleAt(vec2 spot) {
	Knot knot = knotAt(spot, 0, ${MAPLE_KNOTS.toString()}, 67u);
	float swell = smoothstep(0.02, 0.4, noise(61u, vec2(spot.x * 0.16 + 21.0, spot.y * 0.3), 2));
	float sway = (0.2 + 0.55 * swell) * noise(11u, spot * vec2(0.28, 0.5), 2);
	float grain = spot.y + knot.push + sway + 0.03 * noise(23u, spot * vec2(0.8, 2.0), 2);
	float rings = grain * 8.5 + 2.2 * noise(23u, vec2(spot.x * 0.04 + 3.0, grain * 0.6), 2);
	float phase = fract(rings);
	float ring = smoothstep(0.45, 0.88, phase) * (1.0 - smoothstep(0.88, 1.0, phase));
	float own = noise(61u, vec2(spot.x * 0.12, floor(rings) * 3.7), 2);
	float depth = unit(0.35 + 0.5 * knot.eye + 1.5 * own);
	float plank = unit(0.5 + 1.2 * noise(61u, vec2(spot.x * 0.14 + 7.0, grain * 0.42), 2));
	float fibres = noise(37u, vec2(spot.x * 0.8, grain * 44.0), 3);
	float dark = 0.01 + 0.22 * ring * depth + 0.2 * plank + 0.14 * fibres;
	vec3 plain = mix(vec3(1.0), rgb(112.0, 112.0, 112.0), unit(dark));

	return mix(plain, rgb(107.0, 107.0, 107.0), 0.8 * knot.dark);
}
`;

export const SAPELE_SHADER = `
vec3 sapeleAt(vec2 spot) {
	Knot knot = knotAt(spot, ${MAPLE_KNOTS.toString()}, ${KNOT_COUNT.toString()}, 661u);
	float sway = 0.22 * noise(607u, spot * vec2(0.22, 0.4), 2);

	sway += 0.012 * noise(607u, spot * vec2(2.4, 3.0), 2);

	float grain = spot.y + knot.push + sway;
	float lines = knot.eye * (0.5 + 0.5 * sin(grain * 62.0));
	float tone = noise(653u, vec2(spot.x * 0.16, (spot.y + sway) * 0.36), 2);
	float plank = unit(0.5 + 0.22 * knot.eye + 1.3 * tone);
	float ribbon = noise(613u, vec2(spot.x * 0.3, grain * 2.4), 3);
	float band = unit(0.5 + 1.1 * (1.0 - 0.8 * knot.eye) * ribbon);
	float pores = smoothstep(0.05, 0.42, noise(631u, vec2(spot.x * 5.0, grain * 78.0), 2));
	float fibres = noise(641u, vec2(spot.x * 1.4, grain * 30.0), 3);
	float plain = 0.03 + 0.38 * plank + 0.2 * band + 0.24 * pores + 0.18 * fibres;
	float dark = plain + 0.2 * lines + 0.6 * knot.dark;

	return mix(vec3(1.0), rgb(84.0, 84.0, 84.0), unit(dark));
}
`;
