import { RING_COUNT } from '@app/definition/board-ring.constant';

export const MARBLE_SHADER = `
vec3 marbleAt(vec2 spot) {
	vec2 bent = spot + 1.1 * vec2(noise(71u, spot * 0.6, 5), noise(83u, spot * 0.6, 5));
	float presence = unit(0.55 + 1.6 * noise(101u, spot * 0.7, 2));
	float strong = veinAt(noise(97u, bent * 0.75, 3), 0.05) * presence;
	float thin = veinAt(noise(101u, bent * 1.7 + vec2(9.0, 0.0), 3), 0.028) * 0.5;
	float cloud = unit(0.42 + noise(71u, bent * 0.9 + vec2(4.0, 0.0), 5));
	float grain = noise(83u, spot * 26.0, 2);
	float dark = 0.42 * strong + 0.32 * thin + 0.26 * cloud * cloud + 0.04 * grain;

	return mix(vec3(1.0), rgb(125.0, 125.0, 125.0), unit(dark));
}
`;

export const GRANITE_SHADER = `
vec3 graniteAt(vec2 spot) {
	vec2 bent = spot + 0.018 * vec2(noise(131u, spot * 24.0, 3), noise(151u, spot * 24.0, 3));
	float area = noise(173u, spot * 3.2 + vec2(9.0, 0.0), 2);
	float grey = noise(151u, bent * 10.0, 5) + 0.22 * area;
	float smoky = noise(211u, bent * 15.0, 4) + 0.35 * grey;
	float flecks = noise(191u, bent * 25.0, 3) + 0.3 * noise(229u, bent * 48.0, 2);
	float mica = flecks + 0.32 * grey + 0.12 * area;
	float grain = 1.0 + 0.08 * noise(211u, spot * 44.0, 2);
	float beige = smoothstep(-0.12, 0.26, noise(131u, bent * 4.5, 4));
	float light = smoothstep(0.02, 0.42, noise(229u, bent * 11.0, 4));
	vec3 color = mix(rgb(247.0, 247.0, 247.0), rgb(222.0, 222.0, 222.0), 0.7 * beige);

	color = mix(color, rgb(190.0, 190.0, 190.0), 0.72 * smoothstep(-0.14, 0.4, grey));
	color = mix(color, rgb(142.0, 142.0, 142.0), 0.55 * smoothstep(0.1, 0.56, smoky));
	color = mix(color, vec3(1.0), 0.45 * light) * grain;
	color = mix(color, rgb(108.0, 108.0, 108.0), 0.55 * smoothstep(0.26, 0.56, mica));

	return mix(color, rgb(36.0, 36.0, 36.0), 0.88 * smoothstep(0.46, 0.62, mica));
}
`;

export const SLATE_SHADER = `
uniform vec4 uRings[${(RING_COUNT * 2).toString()}];

struct Edge {
	float away;
	float facing;
	float width;
	float shine;
	bool isUpper;
};

struct Ring {
	float shade;
	float calm;
	float bend;
};

float shadeOf(Edge edge) {
	float shaded = max(edge.facing, 0.0);
	float lit = max(-edge.facing, 0.0);
	float wide = 1.0 - smoothstep(0.01, edge.width, edge.away);
	float thin = 1.0 - smoothstep(0.0, 0.07, edge.away);
	float glow = 0.46 * lit * wide * (0.5 + 0.5 * edge.shine);

	return edge.isUpper
		? -0.26 * shaded * thin * edge.shine - glow
		: 0.34 * shaded * wide + 0.14 * lit * thin;
}

Ring ringAt(vec2 spot, vec2 lie, float width, float shine) {
	Ring ring = Ring(0.0, 1.0, 0.0);
	float chips = noise(347u, lie * 9.0, 2);
	float jagged = 0.11 * noise(307u, lie * 2.8 + vec2(70.0, 0.0), 4) + 0.04 * chips;

	for (int index = 0; index < ${RING_COUNT.toString()}; index++) {
		vec4 place = uRings[index * 2];
		vec4 shape = uRings[index * 2 + 1];
		float radius = place.z;
		vec2 off = spot - place.xy;
		vec2 turned = vec2((0.84 * off.x - 0.54 * off.y) / 1.45, 0.54 * off.x + 0.84 * off.y);
		float far = length(turned);

		if (0.0 == radius || far > radius * 1.7 + 0.7) {
			continue;
		}

		vec2 outward = turned / max(far, 0.001);
		vec2 lumps = turned / radius * 0.9 + vec2(place.w * 31.0, 5.0);
		float base = far - radius * (1.0 + 0.5 * noise(331u, lumps, 2)) + jagged;
		float turn = mod(atan(turned.y, turned.x) - shape.x + 6.28318531, 6.28318531) - 3.14159265;
		float border = base - radius * shape.w * turn / 3.14159265;
		float open = smoothstep(shape.y, shape.y + 0.6, 3.14159265 - abs(turn));
		float facing = clamp(-1.7 * outward.y * shape.z, -1.0, 1.0);
		bool isUpper = (0.0 > border) == (0.0 < shape.z);
		Edge edge = Edge(abs(border), facing, width * (0.45 + 0.55 * open), shine, isUpper);
		float fissure = 0.16 * (1.0 - smoothstep(0.0, 0.03, abs(border)));

		ring.shade += open * (shadeOf(edge) + fissure);
		ring.calm *= smoothstep(0.08, 0.4, base);
		ring.bend -= outward.y * 0.4 * radius * exp(-base * base * 30.0) * smoothstep(0.0, 0.2, far);
	}

	return ring;
}

float ledgeAt(vec2 lie, float height, float rise, float width, float shine) {
	float chips = noise(347u, lie * 9.0, 2);
	float jagged = 0.16 * noise(307u, lie * 2.6 + vec2(20.0, 0.0), 4) + 0.05 * chips;
	float level = height + jagged * smoothstep(0.0, 0.045, abs(rise));
	float border = floor(level + 0.5);
	bool isEven = 0.5 > mod(border, 2.0);
	bool isUpper = isEven == (level >= border);
	float facing = (isEven ? 1.0 : -1.0) * clamp(rise / 0.03, -1.0, 1.0);
	float layer = noise(331u, lie * vec2(0.7, 1.2) + vec2(60.0, 0.0), 2);
	float presence = smoothstep(-0.12, 0.3, layer) * smoothstep(0.012, 0.04, abs(rise));

	return presence * shadeOf(Edge(abs(level - border), facing, width, shine, isUpper));
}

float slateHeightAt(vec2 lie) {
	float bent = lie.y + 0.5 * noise(307u, lie * 0.5, 2);

	return 1.15 * bent + 1.5 * noise(331u, vec2(lie.x * 0.3, bent * 0.8), 3);
}

vec3 slateAt(vec2 spot) {
	vec2 lie = vec2(0.84 * spot.x - 0.54 * spot.y, 0.54 * spot.x + 0.84 * spot.y);
	float height = slateHeightAt(lie);
	float rise = slateHeightAt(lie + vec2(0.0, 0.05)) - height;
	float width = 0.05 + 0.1 * unit(0.5 + noise(367u, lie * 1.6, 2));
	float shine = unit(0.5 + 1.6 * noise(347u, lie * 2.0 + vec2(0.0, 9.0), 2));
	Ring ring = ringAt(spot, lie, width, shine);
	float cloud = noise(367u, lie * vec2(0.5, 1.1) + vec2(30.0, 0.0), 3);
	float rough = smoothstep(-0.05, 0.35, cloud);
	float flake = lie.y + ring.bend + 0.12 * noise(307u, lie * 1.5, 3);
	float wrinkle = noise(347u, vec2(lie.x * 2.2, flake * 13.0), 4);
	float mottle = noise(367u, spot * 0.8, 3);
	float dust = noise(347u, spot * 40.0, 2);
	float relief = 1.1 * (rise - 0.0575) + (0.08 + 0.26 * rough) * wrinkle;

	relief += cracks * (ring.shade + ring.calm * ledgeAt(lie, height, rise, width, shine));

	return mix(vec3(1.0), rgb(74.0, 74.0, 74.0), unit(0.42 + relief + 0.2 * mottle + 0.13 * dust));
}
`;
