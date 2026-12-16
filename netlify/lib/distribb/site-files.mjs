// Edits to the shared site files when a Distribb article is added or changed:
// the Insights list, sitemap.xml, llms.txt and the article record.

import { escapeHtml } from './render.mjs';

export const RECORD_PATH = 'netlify/distribb-posts.json';
const MAX_DELIVERIES = 200;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Turns Distribb's slug (or the title) into a safe folder name.
export function cleanSlug(value) {
  return String(value || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

// The article record: Distribb article id -> where the post lives.
export function readRecord(text) {
  if (!text) return { articles: {}, deliveries: {} };
  const parsed = JSON.parse(text);
  return { articles: parsed.articles || {}, deliveries: parsed.deliveries || {} };
}

export function writeRecord(record) {
  const keys = Object.keys(record.deliveries);
  const deliveries = Object.fromEntries(keys.slice(Math.max(0, keys.length - MAX_DELIVERIES)).map((k) => [k, record.deliveries[k]]));
  return `${JSON.stringify({
    _about: 'Written by the Distribb webhook (netlify/functions/distribb-webhook.mjs). Maps Distribb article ids to Insights pages. Edit by hand only to remove a post.',
    articles: record.articles,
    deliveries,
  }, null, 2)}\n`;
}

// Finds the stored post for an article: by id first, then by the slug or URL
// Distribb sends with an update.
export function findStoredPost(record, article) {
  const id = String(article.id);
  if (record.articles[id]) return { id, ...record.articles[id] };
  const hints = [article.external_id, article.slug, article.url, article.published_url]
    .filter(Boolean)
    .map((h) => cleanSlug(String(h).replace(/^https?:\/\/[^/]+\/insights\//, '').replace(/\/+$/, '')));
  for (const [storedId, entry] of Object.entries(record.articles)) {
    if (hints.includes(entry.slug)) return { id: storedId, ...entry };
  }
  return null;
}

const GRID_MARKER = '<div class="seo-links seo-links--grid" data-reveal>';

// Adds the post to the top of the "More guides" list, or refreshes its title.
export function upsertInsightsLink(indexHtml, { slug, title }) {
  const href = `/insights/${slug}/`;
  const link = `<a class="seo-link seo-link--light" href="${href}"><span>${escapeHtml(title)}</span><i class="ph ph-arrow-right" aria-hidden="true"></i></a>`;
  const existing = new RegExp(`<a class="seo-link seo-link--light" href="${escapeRegExp(href)}"><span>[\\s\\S]*?</span><i class="ph ph-arrow-right" aria-hidden="true"></i></a>`);
  if (existing.test(indexHtml)) return indexHtml.replace(existing, link);
  if (indexHtml.includes(`href="${href}"`)) return indexHtml;
  if (!indexHtml.includes(GRID_MARKER)) throw new Error('Could not find the "More guides" list in insights/index.html.');
  return indexHtml.replace(GRID_MARKER, `${GRID_MARKER}${link}`);
}

export function upsertSitemap(xml, { url, lastmod, insightsUrl }) {
  let out = xml;
  const loc = new RegExp(`(<loc>${escapeRegExp(url)}</loc><lastmod>)[^<]*(</lastmod>)`);
  if (loc.test(out)) {
    out = out.replace(loc, `$1${lastmod}$2`);
  } else {
    if (!out.includes('</urlset>')) throw new Error('sitemap.xml has no closing </urlset>.');
    out = out.replace('</urlset>', `  <url><loc>${url}</loc><lastmod>${lastmod}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>\n</urlset>`);
  }
  const hub = new RegExp(`(<loc>${escapeRegExp(insightsUrl)}</loc><lastmod>)([^<]*)(</lastmod>)`);
  return out.replace(hub, (all, a, current, b) => (current < lastmod ? `${a}${lastmod}${b}` : all));
}

const INSIGHTS_LINE = /^- \[Insights\]\(https:\/\/animoplatform\.net\/insights\/\).*$/m;

export function upsertLlms(text, { url, title }) {
  const label = String(title).replace(/[[\]]/g, '');
  const line = `- [${label}](${url})`;
  const existing = new RegExp(`^- \\[[^\\]]*\\]\\(${escapeRegExp(url)}\\).*$`, 'm');
  if (existing.test(text)) return text.replace(existing, line);
  if (INSIGHTS_LINE.test(text)) return text.replace(INSIGHTS_LINE, (m) => `${m}\n${line}`);
  return `${text.replace(/\s*$/, '')}\n\n## Guides\n\n${line}\n`;
}
