import eslint from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import angularEslint from 'angular-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import eslintPluginImportX from 'eslint-plugin-import-x';
import eslintPluginRxjs from 'eslint-plugin-rxjs-updated';
import eslintPluginSonarjs from 'eslint-plugin-sonarjs';
import eslintPluginUnusedImports from 'eslint-plugin-unused-imports';
import globals from 'globals';
import typescriptEslint from 'typescript-eslint';

import angularCustomPlugin from './tools/eslint-plugins/angular/index.js';
import architecturePlugin from './tools/eslint-plugins/architecture/index.js';

function eslintErrorsToWarnings(rules) {
	return Object.fromEntries(
		Object.entries(rules).map(([ruleName, ruleValue]) => {
			if (Array.isArray(ruleValue)) {
				ruleValue[0] = ruleValue[0]?.replace('error', 'warn');
			} else {
				ruleValue = ruleValue?.replace('error', 'warn');
			}

			return [ruleName, ruleValue];
		}),
	);
}

function transformEslintConfigs(config) {
	if (Array.isArray(config)) {
		return config.map((item) => transformEslintConfigs(item));
	}

	if (config && 'object' === typeof config) {
		return Object.fromEntries(
			Object.entries(config).map(([key, value]) => {
				if ('rules' === key) {
					return [key, eslintErrorsToWarnings(value)];
				} else {
					return [key, value];
				}
			}),
		);
	}

	return config;
}

export default defineConfig(
	globalIgnores([
		'**/.angular/**',
		'.pnpm-store/**',
		'.devcontainer/**',
		'.docker/**',
		'**/node_modules/**',
		'**/dist/**',
		'**/out-tsc/**',
		'**/coverage/**',
		'**/.venv/**',
		'ideas/**',
		'tools/rival/**',
		'apps/api/migrations/**',
	]),
	// ── Global ignores & settings ──────────────────────────────────────────────
	{
		settings: {
			'import-x/internal-regex': '^@app/',
		},
		languageOptions: {
			parserOptions: {
				projectService: {
					// Files that no tsconfig `include` picks up: root-level ambient
					// declarations belong to no workspace package, and every `vitest.config.ts`
					// sit outside their package's `rootDir` of `src`, so adding them to the include
					// would break `nest build` with TS6059. Type them against the default project
					// instead of adding a root tsconfig just to satisfy the parser.
					allowDefaultProject: [
						'.env.d.ts',
						'apps/api/vitest.config.ts',
						'apps/web/vitest.config.ts',
						'libs/chess/vitest.config.ts',
					],
				},
				tsconfigRootDir: import.meta.dirname,
			},
		},
	},

	// ── Base: shared rules for TS + JS ─────────────────────────────────────────
	{
		name: 'Base',
		files: ['**/*.ts', '**/*.mts', '**/*.js', '**/*.mjs'],
		plugins: {
			'@stylistic': stylistic,
			'import-x': eslintPluginImportX,
			'unused-imports': eslintPluginUnusedImports,
		},
		rules: {
			// Imports
			'sort-imports': ['warn', { ignoreDeclarationSort: true, ignoreMemberSort: false }],
			'unused-imports/no-unused-imports': 'warn',
			'import-x/no-duplicates': 'warn',
			'import-x/order': [
				'warn',
				{
					'newlines-between': 'always',
					alphabetize: {
						order: 'asc',
					},
				},
			],

			// Format
			'@stylistic/lines-between-class-members': ['warn', 'always', { exceptAfterSingleLine: true }],
			'@stylistic/padding-line-between-statements': [
				'warn',
				{
					blankLine: 'always',
					prev: '*',
					next: ['if', 'for', 'while', 'switch', 'try', 'throw', 'return', 'break', 'continue'],
				},
			],

			// General style
			curly: ['warn', 'all'],
			eqeqeq: ['warn', 'always'],
			yoda: ['warn', 'always'],
			'no-empty': 'warn',
			'no-implicit-coercion': ['warn', { boolean: true }],
			'no-extra-boolean-cast': 'warn',
		},
	},

	// ── App source: enforce path aliases ───────────────────────────────────────
	{
		name: 'App source',
		files: ['apps/web/src/**/*.ts'],
		rules: {
			'no-restricted-imports': [
				'warn',
				{
					patterns: [
						{
							group: ['./*', '../*'],
							message: 'Use path aliases instead of relative imports',
						},
					],
				},
			],
		},
	},

	// ── TypeScript ─────────────────────────────────────────────────────────────
	{
		name: 'TypeScript',
		files: ['**/*.ts', '**/*.mts'],
		plugins: {
			sonarjs: eslintPluginSonarjs,
			rxjs: eslintPluginRxjs,
		},
		extends: [
			transformEslintConfigs(eslint.configs.recommended),
			transformEslintConfigs(typescriptEslint.configs.recommendedTypeChecked),
			transformEslintConfigs(typescriptEslint.configs.strictTypeChecked),
			transformEslintConfigs(typescriptEslint.configs.stylisticTypeChecked),
			transformEslintConfigs(eslintPluginRxjs.configs.recommended),
		],
		rules: {
			...eslintErrorsToWarnings(eslintPluginSonarjs.configs.recommended.rules),

			// TypeScript
			'@typescript-eslint/no-extraneous-class': 'off',
			'@typescript-eslint/unbound-method': 'off',
			'@typescript-eslint/no-inferrable-types': 'warn',
			'@typescript-eslint/no-unnecessary-boolean-literal-compare': 'warn',
			'@typescript-eslint/strict-boolean-expressions': [
				'warn',
				{
					allowNullableObject: false,
					allowNumber: false,
					allowString: false,
				},
			],
			'@typescript-eslint/member-ordering': [
				'warn',
				{
					default: [
						'signature',
						'field',
						'constructor',
						'decorated-method',
						'method',
						'static-method',
						'abstract-method',
						'protected-method',
						'private-method',
					],
				},
			],
			'@typescript-eslint/no-unused-vars': [
				'warn',
				{
					argsIgnorePattern: '^_',
					varsIgnorePattern: '^_',
					caughtErrorsIgnorePattern: '^_',
				},
			],

			// SonarJS
			'sonarjs/no-unused-vars': 'off',
			'sonarjs/unused-import': 'off',
			'sonarjs/no-dead-store': 'off',
			'sonarjs/todo-tag': 'off',
			'sonarjs/fixme-tag': 'off',
			'sonarjs/deprecation': 'off',
			// Flags every `Math.random`. Nothing here draws for security — the only
			// callers pick which of a handful of interchangeable assets to use — and a
			// CSPRNG would be cargo-culting. Revisit if anything ever generates a token.
			'sonarjs/pseudo-random': 'off',
			'no-unused-private-class-members': 'warn',
		},
	},

	// ── Angular (apps/web) ─────────────────────────────────────────────────────
	{
		name: 'Angular',
		files: ['apps/web/**/*.ts'],
		plugins: {
			'angular-custom': angularCustomPlugin,
		},
		extends: [transformEslintConfigs(angularEslint.configs.tsRecommended)],
		processor: angularEslint.processInlineTemplates,
		rules: {
			// Angular fails a request with `HttpErrorResponse`, which implements `Error`
			// without extending it. Both rules would otherwise reject the one error type
			// this app actually handles, in the code under test and in the stubs alike.
			'@typescript-eslint/only-throw-error': [
				'warn',
				{ allow: [{ from: 'package', name: 'HttpErrorResponse', package: '@angular/common' }] },
			],
			'@typescript-eslint/prefer-promise-reject-errors': [
				'warn',
				{ allow: [{ from: 'package', name: 'HttpErrorResponse', package: '@angular/common' }] },
			],

			'@angular-eslint/directive-selector': [
				'warn',
				{ type: 'attribute', prefix: 'app', style: 'camelCase' },
			],
			'@angular-eslint/component-selector': [
				'warn',
				{ type: 'element', prefix: 'app', style: 'kebab-case' },
			],
			'@angular-eslint/component-class-suffix': [
				'warn',
				{ suffixes: ['Layout', 'Page', 'Modal', 'Component'] },
			],
			'angular-custom/no-page-selector': 'warn',
			'angular-custom/component-property-order': [
				'warn',
				['selector', 'templateUrl', 'styleUrl', 'imports'],
			],
			'angular-custom/no-forbidden-component-property': [
				'warn',
				['animations', 'template', 'styles'],
			],
		},
	},

	// ── NestJS (apps/api) ──────────────────────────────────────────────────────
	{
		name: 'NestJS',
		files: ['apps/api/**/*.ts'],
		languageOptions: {
			globals: {
				...globals.node,
				...globals.jest,
			},
		},
	},

	// ── Use cases ──────────────────────────────────────────────────────────────
	{
		name: 'Use cases',
		files: ['apps/*/src/**/*.use-case.ts'],
		plugins: {
			architecture: architecturePlugin,
		},
		rules: {
			'architecture/use-case-execute-only': 'warn',
		},
	},

	// ── JavaScript ─────────────────────────────────────────────────────────────
	{
		name: 'JavaScript',
		files: ['**/*.js', '**/*.mjs'],
		extends: [transformEslintConfigs(eslint.configs.recommended)],
		languageOptions: {
			globals: {
				...globals.node,
			},
		},
		rules: {
			'@typescript-eslint/no-require-imports': 'off',
		},
	},

	// ── HTML ───────────────────────────────────────────────────────────────────
	{
		name: 'HTML',
		files: ['apps/web/**/*.html'],
		extends: [
			...angularEslint.configs.templateRecommended,
			...angularEslint.configs.templateAccessibility,
		],
		rules: {
			'@angular-eslint/template/click-events-have-key-events': 'warn',
			'@angular-eslint/template/interactive-supports-focus': 'warn',
			'@angular-eslint/template/elements-content': [
				'warn',
				{
					allowList: ['appThemed'],
				},
			],
		},
	},

	// ── Tests ──────────────────────────────────────────────────────────────────
	{
		name: 'Tests',
		files: ['**/*.spec.ts', '**/*.spec.js', '**/*.test.ts', '**/*.test.js'],
		rules: {
			'@typescript-eslint/no-unsafe-call': 'off',
			'@typescript-eslint/no-unsafe-assignment': 'off',
			'@typescript-eslint/no-unsafe-member-access': 'off',
			'sonarjs/no-hardcoded-credentials': 'off',
			'sonarjs/no-hardcoded-passwords': 'off',
			'sonarjs/no-hardcoded-secrets': 'off',
			'sonarjs/no-skipped-tests': 'off',
		},
	},

	// ── Angular tests ──────────────────────────────────────────────────────────
	{
		name: 'Angular tests',
		files: ['apps/web/**/*.spec.ts'],
		plugins: {
			'angular-custom': angularCustomPlugin,
		},
		rules: {
			// A test host is a line of markup that exists to mount something else, and it
			// belongs beside the test that reads it: a `templateUrl` would only buy a file
			// nobody opens. `animations` and `styles` stay forbidden here too.
			'angular-custom/no-forbidden-component-property': ['warn', ['animations', 'styles']],
		},
	},

	// ── i18n keys ──────────────────────────────────────────────────────────────
	{
		name: 'i18n keys',
		files: ['apps/web/src/app/i18n/**/keys.ts'],
		rules: {
			// Generated maps of translation keys: the name says what the string labels
			// (`PASSWORD`), and the value is a ULID pointing at a message. Nothing here is
			// a credential, but the heuristics read every one of them as one.
			'sonarjs/no-hardcoded-credentials': 'off',
			'sonarjs/no-hardcoded-passwords': 'off',
			'sonarjs/no-hardcoded-secrets': 'off',
		},
	},

	// ── Complexity ─────────────────────────────────────────────────────────────
	{
		name: 'Complexity',
		files: ['**/*.ts', '**/*.mts', '**/*.js', '**/*.mjs'],
		ignores: [
			'**/*.spec.ts',
			'**/*.spec.js',
			'**/*.test.ts',
			'**/*.test.js',
			'**/*.test.mjs',
			'**/.angular/**',
		],
		rules: {
			'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
			'max-lines-per-function': [
				'warn',
				{ max: 30, skipBlankLines: true, skipComments: true, IIFEs: true },
			],
		},
	},
);
