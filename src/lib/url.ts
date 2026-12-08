/**
 * URL scheme: every page lives at its path plus an `/en/` suffix.
 *
 *   /            → /en/
 *   /pricing     → /pricing/en/
 *   /blog/<slug> → /blog/<slug>/en/
 *
 * The site is English-only; the suffix is a fixed part of every page URL, not
 * a language switch. Code refers to pages by their plain path ("/pricing")
 * and passes it through `localize()` wherever it becomes an href, a canonical
 * or a schema URL, so the scheme is defined in exactly one place.
 *
 * Old suffix-less URLs are 301-redirected in astro.config.mjs.
 */

export const LOCALE_SUFFIX = 'en';

const SUFFIX_RE = new RegExp(`/${LOCALE_SUFFIX}/?$`);

/**
 * Plain page path → public URL. Keeps `#hash` and `?query`, leaves external
 * links, protocol-relative URLs and already-localized paths untouched.
 *
 *   localize('/terms#refunds') → '/terms/en/#refunds'
 *   localize('/#movies')       → '/en/#movies'
 */
export function localize(href: string): string {
	if (!href.startsWith('/') || href.startsWith('//')) return href;
	const match = href.match(/^([^?#]*)(.*)$/)!;
	const path = match[1].replace(/\/+$/, '');
	const rest = match[2];
	if (SUFFIX_RE.test(`${path}/`) && path !== '') return `${path}/${rest}`;
	return `${path}/${LOCALE_SUFFIX}/${rest}`;
}

/** Public URL path → plain page path: '/pricing/en/' → '/pricing', '/en/' → '/'. */
export function unlocalize(pathname: string): string {
	const path = pathname.replace(/\/+$/, '');
	if (path === `/${LOCALE_SUFFIX}`) return '/';
	return path.replace(SUFFIX_RE, '') || '/';
}

/** True when a root-relative path already carries the `/en/` suffix. */
export const isLocalized = (pathname: string): boolean =>
	SUFFIX_RE.test(pathname.replace(/[?#].*$/, ''));
