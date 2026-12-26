import { join } from 'node:path';
import { parseArgs } from 'node:util';

import sharp from 'sharp';

import { TEXTURES } from './textures.mjs';

const SQUARES = 10;
const CHANNELS = 3;

const { values, positionals } = parseArgs({
	allowPositionals: true,
	options: {
		out: { type: 'string', default: join(process.cwd(), 'apps', 'web', 'public', 'texture') },
	},
});

function paint(pixels, colorAt) {
	const data = Buffer.alloc(pixels * pixels * CHANNELS);

	for (let index = 0; index < pixels * pixels; index++) {
		const x = ((index % pixels) / pixels) * SQUARES;
		const y = (Math.floor(index / pixels) / pixels) * SQUARES;

		for (const [channel, value] of colorAt(x, y).entries()) {
			data[index * CHANNELS + channel] = Math.round(Math.max(0, Math.min(255, value)));
		}
	}

	return data;
}

async function write(name) {
	const { pixels, quality, create } = TEXTURES[name];
	const raw = { width: pixels, height: pixels, channels: CHANNELS };
	const { size } = await sharp(paint(pixels, create()), { raw })
		.webp({ quality, smartSubsample: true })
		.toFile(join(values.out, `${name}.webp`));

	console.log(`✅ ${name}.webp ${Math.round(size / 1000).toString()} kB`);
}

const unknown = positionals.filter((name) => !Object.hasOwn(TEXTURES, name));

if (0 < unknown.length) {
	console.error(`❌ Unknown texture: ${unknown.join(', ')}`);
	process.exit(1);
}

for (const name of 0 < positionals.length ? positionals : Object.keys(TEXTURES)) {
	await write(name);
}
