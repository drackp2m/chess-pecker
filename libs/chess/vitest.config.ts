import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		name: { label: 'chess', color: 'green' },
		environment: 'node',
		include: ['src/**/*.spec.ts'],
	},
});
