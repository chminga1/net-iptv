import { readFile, writeFile } from 'node:fs/promises';
import type { AstroIntegration } from 'astro';

interface VercelRoute {
	src?: string;
	headers?: Record<string, string>;
	status?: number;
	[key: string]: unknown;
}

/**
 * Makes every legacy URL reach its /en/ page in a single 301.
 *
 * With `trailingSlash: 'always'`, the Vercel adapter puts Vercel's slash
 * normaliser (`/pricing` → 308 `/pricing/`) ahead of the redirects from
 * astro.config.mjs, whose sources it writes as `/pricing/`. The old canonical
 * form `/pricing` would therefore take two hops: 308 to `/pricing/`, then
 * 301 to `/pricing/en/`.
 *
 * After the adapter writes `.vercel/output/config.json`, this moves each 301
 * whose destination ends in `/en/` above the normaliser and widens its source
 * to match both forms (`^/pricing/?$`). Must be registered after the adapter;
 * the build fails if the file is missing or the rules can't be found, rather
 * than shipping a silent chain.
 */
export function vercelLegacyRedirects(): AstroIntegration {
	let configJson: URL;
	return {
		name: 'net-iptv:vercel-legacy-redirects',
		hooks: {
			'astro:config:done': ({ config }) => {
				configJson = new URL('.vercel/output/config.json', config.root);
			},
			'astro:build:done': async ({ logger }) => {
				const config = JSON.parse(await readFile(configJson, 'utf8')) as { routes: VercelRoute[] };
				const isLegacy = (r: VercelRoute) => r.status === 301 && /\/en\/$/.test(r.headers?.Location ?? '');
				const legacy = config.routes.filter(isLegacy);
				if (!legacy.length) throw new Error('[vercel-legacy-redirects] no legacy 301 routes found in config.json');

				const widened = legacy.map((r) => ({
					...r,
					// ^/pricing/$ → ^/pricing/?$ ; the root ^/$ stays as it is.
					src: r.src === '^/$' ? r.src : r.src!.replace(/\/\$$/, '/?$'),
				}));
				const rest = config.routes.filter((r) => !isLegacy(r));
				// Keep the .well-known passthrough first, then the legacy rules,
				// then everything else (slash normaliser, filesystem, functions).
				const wellKnown = rest.findIndex((r) => r.src?.startsWith('^/\\.well-known'));
				rest.splice(wellKnown + 1, 0, ...widened);
				config.routes = rest;

				await writeFile(configJson, JSON.stringify(config, null, '\t'));
				logger.info(`Moved ${widened.length} legacy 301 redirects ahead of the trailing-slash rule.`);
			},
		},
	};
}
