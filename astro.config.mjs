// @ts-check
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import vercel from '@astrojs/vercel';
import sitemap from '@astrojs/sitemap';

import { satteri } from '@astrojs/markdown-satteri';

import { blogCtaPlugin } from './src/lib/blog-cta-plugin';
import { sitemapNoindex } from './src/lib/sitemap-noindex';
import { vercelLegacyRedirects } from './src/lib/vercel-legacy-redirects';

/**
 * Production origin, used for canonical URLs, the sitemap, robots.txt and
 * schema. SITE_URL overrides it, e.g. for a staging domain.
 */
const SITE_URL = process.env.SITE_URL ?? 'https://www.netiptv.app';

/**
 * URL scheme: every page ends in /en/ (/pricing → /pricing/en/, / → /en/).
 * See src/lib/url.ts. The old suffix-less URLs get a permanent 301 here.
 *
 * Blog posts and topic pages are listed one by one, read from the content
 * folder, instead of a /blog/[slug] pattern: a pattern would also match the
 * new blog index /blog/en and redirect it to /blog/en/en/.
 */
const STATIC_PAGES = ['/features', '/pricing', '/devices', '/faq', '/contact', '/privacy', '/terms', '/blog'];

/** @returns {Record<string, { status: 301, destination: string }>} */
function legacyRedirects() {
  const dir = new URL('./src/content/blog/', import.meta.url);
  const posts = readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .map((file) => ({ slug: file.replace(/\.md$/, ''), source: readFileSync(new URL(file, dir), 'utf8') }))
    .filter(({ source }) => !/^draft:\s*true\s*$/m.test(source));
  const clusters = new Set(posts.map(({ source }) => source.match(/^cluster:\s*(\S+)\s*$/m)?.[1]).filter(Boolean));

  const paths = [
    ...STATIC_PAGES,
    ...posts.map(({ slug }) => `/blog/${slug}`),
    ...[...clusters].map((id) => `/blog/topic/${id}`),
  ];
  return {
    '/': { status: 301, destination: '/en/' },
    ...Object.fromEntries(paths.map((path) => [path, { status: 301, destination: `${path}/en/` }])),
  };
}

// https://astro.build/config
export default defineConfig({
  site: SITE_URL,

  // Page URLs always end in a slash (/pricing/en/); the Vercel adapter
  // redirects the slash-less form to it.
  trailingSlash: 'always',

  redirects: legacyRedirects(),

  vite: {
    plugins: [tailwindcss()]
  },

  integrations: [
    // Lists every prerendered page; drafts never build, and API routes are
    // on-demand so they are never listed.
    sitemap({
      // Only canonical page URLs (…/en/); never the legacy redirect sources.
      filter: (page) => new URL(page).pathname.endsWith('/en/'),
    }),
    // Must follow sitemap(): drops pages that render a robots noindex.
    sitemapNoindex(),
    // Must run after the Vercel adapter: one-hop 301s for legacy URLs.
    vercelLegacyRedirects(),
  ],

  markdown: {
    // Astro 7's default Markdown processor, extended with the blog CTA plugin.
    processor: satteri({ hastPlugins: [blogCtaPlugin] }),
  },

  adapter: vercel()
});
